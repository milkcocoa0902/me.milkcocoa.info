---
title: "RDS for PostgreSQLのaws_lambda拡張で「能動的Transactional Outbox」を試してみた"
description: '普段はDBからLambdaを呼んですぐにイベントを送り、途中で止まったらOutboxの記録をたどって処理を再開できないでしょうか。RDS for PostgreSQLのaws_lambda拡張とEventBridge Schedulerを使い、取りこぼしの回収と書き込みにかかる時間を検証しました。'
date: '2026-12-27T21:33:17.401+09:00'
emoji: "📬"
type: "tech"
topics:
  - AWS
  - PostgreSQL
  - Lambda
  - EventBridge
  - SQS
published: true
---
:::message
この記事は[個人ブログに掲載している記事](https://me.milkcocoa.info/articles/rds-aws-lambda-transactional-outbox)のミラーです。

**初稿執筆日：2026年12月27日**

記事内の情報は執筆時点のものです。

個人ブログの記法に従っているため、Zennでは表示が崩れることがあります。その場合は、上記リンクから個人ブログをご覧ください。
:::

## はじめに

アプリケーションを開発していると、DBの更新にあわせて外部のシステムに処理を依頼したいことがあります。

ところが、DBの更新をROLLBACKしても、相手がすでに受け付けた依頼までは取り消せません。

途中で障害が起きたとき、**どの処理がどこまで進んでいて、どこからやり直せばいいのか**。復旧にあたる立場なら、まずそこを知りたいところです。

### 注文の登録と出荷依頼、どちらを先にするか

ネットショップを例に考えてみます。ショップと倉庫は別々のシステムを使っています。ショップがAmazon SQSに「注文が確定した」というメッセージを送ると、倉庫側のシステムがそれを受け取って出荷を手配します。

| ショップ側の処理の順番 | 途中で失敗した場合 |
|---|---|
| 注文をCOMMIT → SQSに送信 | COMMIT直後にアプリが落ちると、注文は確定しても倉庫に出荷依頼が届かない |
| SQSに送信 → 注文をCOMMIT | 注文の登録をROLLBACKしても、倉庫では出荷の手配が進んでしまう |

特に困るのは、注文履歴だけでは **どの注文の出荷依頼を送りそびれたか** が分からないことです。片っ端から送り直すと、二重に出荷してしまうかもしれません。

### 外部に依頼すべきことをDBに残す

こういうときに使えるのが、[Transactional Outboxパターン](https://docs.aws.amazon.com/ja_jp/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)です。

注文を登録するDBに、後から送るイベントを記録するテーブル（Outbox）を用意します。そして、次の2つを **同じトランザクションで** 行います。

1. 注文テーブルに注文を登録する。
2. Outboxに「注文が確定した」というイベントを書き込む。

COMMITすれば両方の記録が残り、ROLLBACKすれば両方とも取り消されます。後から別のプロセスがOutboxを読み、COMMIT済みのイベントだけをSQSに送ります。

私がTransactional Outboxの本質だと考えているのは、分散システムの **可観測性と回復性を高めること** です。今回は、障害が起きたときに次の2つができるよう、イベントごとに処理の完了も記録します。

- 未完了のイベントを見つけ、そのIDを手がかりに **どこまで処理が進んだかをログで追う**。
- 注文を登録し直さずに、**Outboxに残ったイベントから配送を再開する**。

### Outboxを何秒おきに見に行くか

Outboxを定期的に確認して、新しいイベントがあればSQSに送る。これでよさそうですが、確認の間隔にちょっと悩みます。

- **10秒おき** だと、確認した直後に入った注文の通知がほぼ10秒遅れます。
- **1秒おき** だと、注文の入らない夜中も毎秒DBに問い合わせることになります。

### DBのほうからLambdaを呼べないか

CDC（Change Data Capture）やPostgreSQLの [`LISTEN` / `NOTIFY`](https://www.postgresql.org/docs/17/sql-notify.html) で変更を検知する方法もあります。ただ、できればOutboxを監視するためだけにプロセスを常駐させたくありません。

そこで目を付けたのが、Amazon RDS for PostgreSQLの `aws_lambda` 拡張です。SQLからAWS Lambdaを呼び出せるので、OutboxへのINSERTをきっかけに配送を始められそうです。

この記事では、こうしてDB自身が配送処理を呼び出す構成を **能動的Transactional Outbox** と呼びます。

今回は、注文の書き込みとイベントの配送にかかる時間を測りました。さらに、配送が途中で止まる状況を意図的に作り、Outboxの記録から処理を再開できるか試しました。

## DBからLambdaに渡すのは「Outboxを見に来て」という通知だけ

![RDSのaws_lambdaとEventBridge Schedulerが同じDispatcherを起動する。Dispatcherは未完了の行を検索してSQSにイベントIDを送り、Workerが処理結果と完了時刻を同じDBに保存する。](/images/rds-aws-lambda-transactional-outbox/architecture.png)

1. **アプリケーション** が注文を `orders` に、`OrderCreated` イベントを `outbox` に書き込みます。OutboxのINSERTトリガーがDispatcherを非同期で呼び出します。
2. **Dispatcher Lambda** が別のDB接続でOutboxを検索します。COMMIT済みのイベントのうち、Workerの処理が終わっていないものを探し、そのIDをSQSに送ります。
3. **Worker Lambda** がそのIDでOutboxからイベントを取得し、処理結果と完了時刻を同じDBに記録します。

今回は倉庫に出荷を依頼する代わりに、Workerが別テーブルに注文IDと金額を記録します。

この記事では、SQSにイベントIDを送ることを **送信** と呼びます。**配送完了** とするのは、Workerが処理結果と完了時刻を一緒にCOMMITした時点です。

### トリガーからイベントIDを渡さない理由

トリガーがDispatcherを呼び出すのは **注文をCOMMITする前** です。その後に注文をROLLBACKしても、Lambdaの呼び出しは取り消せません。

そこで、どのイベントを送るかはDispatcherがOutboxを読んで決めます。トリガーから渡すのは次の2項目だけです。

```json
{
  "source": "outbox",
  "wake_id": "cf2b2790-73b9-451f-890f-546c4d3aaa5a"
}
```

`wake_id` は、DB側の通知とDispatcherのログを突き合わせるためのIDです。

:::message EventBridge Schedulerの役割
DispatcherがCOMMIT前に検索を始めると、今回のイベントはまだ見えません。取りこぼしに備えて、同じDispatcherを定期的に起動します。
:::

## DBからの通知だけで、どこまで配送できたか

まず、この構成で注文を1件ずつ登録してみました。東京リージョンで、RDS for PostgreSQL 17（db.t4g.small）とPython 3.13のLambda（256MB）を使っています。

次の注文の通知で前のイベントまで拾えてしまうと、どの通知で配送できたのか分かりにくくなります。そこで今回はSchedulerを無効にし、1件の配送が終わるまで次の注文を入れませんでした。

**配送時間** は、注文登録用のLambdaがDBからCOMMITの応答を受け取ってから、WorkerがCOMMIT直後のログを出すまでの時間です。別々のLambdaで記録した時刻を使うため、値は概算です。

| 登録件数 | その注文の通知だけで配送できた件数 | 配送時間の中央値 | p95 |
|---|---:|---:|---:|
| 初回の1件 | 1/1 | 12,955.1ms | — |
| 50件 | 50/50 | 471.6ms | 542.7ms |
| 100件・1回目 | 100/100 | 470.2ms | 530.0ms |
| 100件・2回目 | 100/100 | 466.2ms | 558.4ms |
| 全件 | 251/251 | 469.6ms | 544.0ms |

**251件とも、その注文の通知だけで配送できました。**

最初の1件だけは約13秒かかりました。Dispatcherの起動ログが出るまでに約2秒、そこからWorkerが結果を確定するまでにさらに約11秒です。ログを追ってみましたが、原因までは分かりませんでした。

:::details 通知から配送完了までの確認方法

| 手がかり | 照合した記録 |
|---|---|
| `wake_id` | DBの `NOTICE` とDispatcherの起動ログ |
| DispatcherのリクエストID | イベントIDとSQSが返したメッセージID |
| SQSのメッセージID | Workerの受信ログとCOMMITのログ |

別のDB接続で完了時刻を確認し、注文IDと金額が一致する結果が1件だけあることも確かめました。

注文登録用Lambdaの応答後、約30秒待っても配送を確認できなければSchedulerを有効にする予定でした。

:::

注文を並行して登録したときの性能や、定期ポーリングとの速度差は測っていません。

## 注文を書き込む側はどれだけ待つのか

先ほどの約470msは、注文をCOMMITした後の話です。トリガーからLambdaを呼ぶのはその前なので、注文の登録自体にかかる時間も気になります。

測定は「通知あり」「通知なし」の順に行いました。通知なしのときはトリガーだけを無効にし、1件書き込むたびにDispatcherを手動で起動して配送完了を待ちました。

どちらも注文ごとにDBに接続し直し、初回の1件を除いて250件ずつ比較しました。

| 計測区間 | 通知なしの中央値 | 通知ありの中央値 | 通知なしのp95 | 通知ありのp95 |
|---|---:|---:|---:|---:|
| OutboxへのINSERT | 2.85ms | 52.07ms | 10.66ms | 85.76ms |
| COMMIT呼び出し | 2.72ms | 1.53ms | 9.45ms | 3.09ms |
| トランザクション全体 | 11.84ms | 60.64ms | 28.76ms | 98.68ms |

トランザクション全体の中央値は、**通知ありのほうが約50ms長くなりました。** OutboxへのINSERTだけを見ても、ほぼ同じ差が出ています。

![書き込み時間の累積分布。50ms以内に完了した割合は通知なし98.8%、通知あり13.6%。](/images/rds-aws-lambda-transactional-outbox/write-latency.png)

非同期呼び出しでも、Lambda APIから[リクエストを受理したことを示す202応答](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/invocation-async.html)が返るまで、OutboxへのINSERTは終わりません。先に在庫数を更新していれば、[在庫の行ロック](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS)を持ったまま応答を待ちます。

ただし、同じトランザクションで続けてINSERTしたときは、2文目のほうが速く終わりました。毎回約50msの差が出るとは限りません。

:::details 同じトランザクションで2回INSERTしたときの所要時間

通知を有効にして、1文につき5行ずつINSERTしました。

| 試行 | 1文目 | 2文目 |
|---|---:|---:|
| 1回目 | 61.5ms | 25.6ms |
| 2回目 | 57.2ms | 18.4ms |

:::

## INSERTトリガーからaws_lambdaを呼び出す

:::details NAT Gatewayを使わない場合の接続設定

RDSとLambdaには同じVPCのプライベートサブネットを使いました。Lambda API、SQS、Secrets ManagerにはインターフェイスVPCエンドポイント経由で接続します。

| 通信 | 今回の設定 |
|---|---|
| RDS → Lambda API | プライベートDNSを有効化。DBのセキュリティグループからTCP 443を許可 |
| Dispatcher・Worker → RDS | TCP 5432。関数ごとにDBユーザーを分けてIAM DB認証 |
| Dispatcher → SQS | 実行ロールに対象キューへの送信を許可 |
| 検証用Lambda → Secrets Manager | DB初期化・注文登録用にマスターユーザーの接続情報を取得 |

[RDSの設定](https://docs.aws.amazon.com/ja_jp/AmazonRDS/latest/UserGuide/PostgreSQL-Lambda.html)

- `Lambda` 機能に、Dispatcherへの `lambda:InvokeFunction` を許可したIAMロールを関連付け
- DBパラメータ `rds.custom_dns_resolution` を `1` に設定

:::

### Dispatcherの呼び出しはINSERT文ごとに最大1回

1文で10行INSERTしても、Dispatcherを10回起こす必要はありません。そこで `FOR EACH STATEMENT` を使います。以下のSQLでは試験用の処理を省いています。

```sql
CREATE EXTENSION IF NOT EXISTS aws_lambda CASCADE;

CREATE OR REPLACE FUNCTION poc.notify_dispatcher()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    signal jsonb;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM inserted) THEN
        RETURN NULL;
    END IF;

    signal := jsonb_build_object(
        'source', 'outbox',
        'wake_id', gen_random_uuid()
    );
    RAISE NOTICE 'invoke_attempt wake=%', signal->>'wake_id';
    PERFORM poc.wake(signal);
    RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER outbox_wakeup
AFTER INSERT ON poc.outbox
REFERENCING NEW TABLE AS inserted
FOR EACH STATEMENT EXECUTE FUNCTION poc.notify_dispatcher();
```

文単位のトリガーは、1行も追加されなかったときにも呼ばれます。[`REFERENCING NEW TABLE`](https://www.postgresql.org/docs/17/sql-createtrigger.html) で追加された行を参照し、0件ならDispatcherを呼ばずに終了します。

`poc.wake` ではDispatcherのARNを指定し、`invocation_type` を `Event` にして非同期で呼び出します。以下は関数の抜粋です。

```sql
SELECT dispatcher_arn INTO STRICT target FROM poc.settings;
BEGIN
    SELECT status_code INTO code
    FROM aws_lambda.invoke(target, signal, invocation_type => 'Event');
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'invoke_failed wake=% sqlstate=%',
                  signal->>'wake_id', SQLSTATE;
    RETURN;
END;
```

呼び出し時の例外を捕捉したら、警告を残して注文の登録を続けます。Outboxにイベントが残れば、次の走査で拾えるためです。上の抜粋では省きましたが、202以外の応答も警告として記録します。

ただし、ARNの取得は例外処理の対象外です。[`WHEN OTHERS` で捕捉できない例外](https://www.postgresql.org/docs/17/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING)もあります。IAMで呼び出しを拒否した場合の挙動は未検証です。

## Outboxの行をいつ処理済みにするか

[AWSの実装例](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)では、SQSへの送信に成功したらOutboxの行を削除します。今回はWorkerの処理まで追いたいので、**Workerが結果を確定するまで、送信済みのイベントも未完了として残します**。

その間にDispatcherがもう一度起動すると、同じイベントIDを再送することがあります。そこで、Worker側で処理結果の二重登録を防ぎます。

### Dispatcherはロック中の行を飛ばす

ほかのDispatcherが送信中なら、先に別のイベントを送ります。[`SKIP LOCKED`](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE) でロック中の行を飛ばし、未完了の行を古い順に最大10件取得します。

```sql
SELECT id, created_at
FROM poc.outbox
WHERE processed_at IS NULL
ORDER BY created_at, id
LIMIT 10
FOR UPDATE SKIP LOCKED;
```

取得した行は `FOR UPDATE` でロックしたまま、イベントIDをまとめてSQSに送ります。全件の送信を確認したらCOMMITし、ロックを解放します。

送信後も、Workerが処理するまでは `processed_at` がNULLのままです。先頭から検索し直すと、同じ10件を繰り返し送ってしまいます。

そこで、1回の検索で取得した最大10件を1ページとして読み進めます。

- **次のページ**は、最後に取得した行の `(created_at, id)` を目印に、その続きから読みます。
- **次の起動時**は、前回飛ばした行も拾えるように、先頭から読み直します。

この検索用に、未完了の行だけを対象とした `(created_at, id)` の部分インデックスを作りました。`ORDER BY` で決めるのはOutboxを読む順番です。[SQS Standardの配送順は保証されません](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html)。今回は注文ごとにイベントは1件です。

:::details SQSへの送信が一部だけ失敗したら

`SendMessageBatch` は [HTTP 200でも一部の送信に失敗することがあります](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SendMessageBatch.html)。`Successful` に全件のIDがそろい、`Failed` が空なら成功です。

それ以外は例外を投げてROLLBACKしますが、SQSが受け付けた分は取り消せません。

:::

### Workerはロックが外れるのを待つ

同じイベントが2つのWorkerに届いたとき、後から来たWorkerはロックが外れるまで待ちます。先に処理を始めたWorkerが失敗したら、もう一方が引き継ぐためです。

Workerは受信したイベントIDの重複を除き、次のUPDATEで未完了の行だけを取得します。`%s` にはpsycopgでUUIDの配列を渡します。

```sql
UPDATE poc.outbox
SET processed_at = clock_timestamp()
WHERE processed_at IS NULL
  AND id = ANY(%s::uuid[])
RETURNING id, event_type, payload;
```

このUPDATEで行をロックし、`processed_at` に仮の時刻を入れます。Workerが処理するのは **`RETURNING` で返ってきたイベントだけ** です。

今回は出荷依頼の代わりに、同じDBの結果テーブルにイベントID、注文ID、金額を記録します。最後に仮の時刻を実際の完了時刻に書き換え、処理結果と一緒にCOMMITします。

[`READ COMMITTED` で同じ行へのUPDATEが競合した場合](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED)、待っていたWorkerの動作は次のように分かれます。

| 先に処理したWorker | `processed_at` | 待っていたWorker |
|---|---|---|
| COMMIT | 完了時刻が入る | 更新対象から外れるので、処理をスキップする |
| ROLLBACK | NULLに戻る | その行を更新して処理を引き継ぐ |

`RETURNING` に含まれなかったIDは、Outboxを再検索して処理済みか確認します。該当する行がなければ異常として扱います。

ロック待ちがタイムアウトした場合はWorkerをエラーで終了させ、SQSからの再配送を待ちます。

:::message alert 実際に倉庫へ出荷を依頼する場合
倉庫が依頼を受け付けた直後にWorkerが落ちることもあります。再試行で二重出荷しないよう、倉庫側でもイベントIDなどで同じ依頼を判別する必要があります。
:::

### Dispatcherの再送とSQSの再配送

Dispatcherが同じイベントIDを再送すると、SQSは新しいメッセージIDを発行します。一方、SQSが同じメッセージを再配送するときは、メッセージIDも同じです。

今回試したのは **SQSからの再配送** です。Dispatcherからの再送を止め、WorkerがCOMMITする前と後で、それぞれ例外を起こしました。どちらも約180秒後に同じメッセージIDで再受信し、受信回数が1から2に増えました。

| 例外を起こしたタイミング | 再配送された件数（各2回の合計） | 再配送時のUPDATEの結果 |
|---|---:|---|
| 最初の結果を登録した後、COMMITする前 | 14件 | 14件を再取得し、結果を各1件確定 |
| COMMITした後、Lambdaが応答する前 | 11件 | 取得は0件。既存の結果と完了時刻も変化なし |

:::details 再配送の試験条件とバッチの内訳

- 各試験は注文10件。Schedulerは無効。
- トリガーで起動したDispatcherの検索結果が0件だったことを確認してからCOMMIT。その後、Dispatcherを手動で1回だけ起動。
- Workerのタイムアウトは30秒、[SQSの可視性タイムアウトは180秒](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/services-sqs-configure.html)。
- 部分バッチ応答は無効。[例外が起きたバッチ（太字）全体が再配送の対象](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/services-sqs-errorhandling.html)。

| 例外を発生させた位置 | 初回の受信件数 | 再受信件数 | 再受信時のUPDATEで取得した件数 |
|---|---|---|---:|
| COMMIT前・1回目 | **8** ＋ 2 | 6 ＋ 2 | 8 |
| COMMIT前・2回目 | **6** ＋ 4 | 3 ＋ 3 | 6 |
| COMMIT後・1回目 | 3 ＋ **7** | 1 ＋ 6 | 0 |
| COMMIT後・2回目 | 6 ＋ **4** | 4 | 0 |

:::

二重登録があれば分かるように、結果テーブルのイベントIDには一意制約を付けていません。どの試験でも、注文IDと金額が一致する結果はイベントごとに1件ずつでした。

## DispatcherがCOMMIT前に検索を始めるとどうなるか

ここまでの再配送は、SQSがメッセージを受け付けていることが前提です。ところが、Dispatcherが正常に動いても、SQSに何も送られないことがあります。

`AFTER INSERT` の `AFTER` は、あくまでINSERTの後です。PostgreSQLでは [`AFTER` トリガーもトランザクションの一部](https://www.postgresql.org/docs/17/trigger-definition.html)なので、Lambdaを呼び出す時点では注文もイベントもまだCOMMITされていません。

今回の分離レベル（`READ COMMITTED`）では、Dispatcherが **SELECTを始めた時点** で未確定だったイベントは、検索中にCOMMITされてもそのSELECTでは見えません。

ほかに未完了の行がなければ、Dispatcherは0件のまま正常終了します。Lambdaは再試行せず、SQSにも再配送できるメッセージがありません。こうして通知が空振りし、イベントだけがOutboxに取り残される現象を、ここでは **Lost Wake-up** と呼びます。

### COMMITの前に走査が終わる状況を作る

先ほどの251件のうち2件は、COMMITの応答より約80ms早くDispatcherの起動ログが出ていました。それでも、どちらも最初の検索でイベントを拾えています。起動時刻だけでは、SELECTを始めた時点で行が見えていたかは分かりません。

そこで、確実に空振りさせるため、Dispatcherが検索を終えるまで注文のCOMMITを待つことにしました。

1. **書き込み側** が注文とイベントをINSERTし、トランザクションを開いたままにする。
2. **Dispatcher** が別の接続でOutboxを検索し、試験用テーブルに送信件数とリクエストIDを記録してCOMMITする。
3. **書き込み側** がその記録を読み、送信が0件だったことを確認してから、注文とイベントをCOMMITまたはROLLBACKする。

[`READ COMMITTED` ではSQL文ごとにスナップショットを取り直します](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED)。そのため、書き込み側はトランザクションを開いたままでも、DispatcherがCOMMITした記録を次のSELECTで確認できます。

:::details Dispatcherが検索結果を記録するテーブル

```sql
CREATE TABLE poc.scans (
    wake_id uuid PRIMARY KEY,
    request_id text NOT NULL,
    sent integer NOT NULL,
    finished_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
```

試験時は、書き込み側でINSERT前に決めた試験ID（`probe`）を通知に追加します。Dispatcherはこの値を `poc.scans.wake_id` に記録します。

:::

:::details 書き込み側で検索の完了を待つコード

```python
# 注文とOutboxのINSERT後、同じトランザクション内で実行
deadline = monotonic() + 60
while monotonic() < deadline:
    row = conn.execute(
        "SELECT request_id, sent FROM poc.scans WHERE wake_id = %s",
        (probe,),
    ).fetchone()
    if row is not None:
        request_id, sent = row
        if sent != 0:
            raise RuntimeError("他の未完了イベントが混ざっています")
        break
    sleep(0.25)
else:
    raise TimeoutError("走査を確認できなかったためROLLBACK")

# ここまで来てから、検証ケースに応じてCOMMITまたはROLLBACK
```

:::

### 同じ空振りでも、ROLLBACKとCOMMITで結果が変わる

まず、Outboxに1文で10行INSERTし、Dispatcherの走査が終わってからROLLBACKしました。SQSへの送信は0件で、DBには注文もイベントも処理結果も残りませんでした。

:::details INSERTした行数と文の数を変えたときの通知回数

各ケースを2回ずつ試しました。

| 入力 | 1試行あたりのInvoke受理 | SQS送信 |
|---|---:|---:|
| 0行をINSERT | 0回 | 0件 |
| 10行を1文でINSERTしてROLLBACK | 1回 | 0件 |
| 5行ずつ2文でINSERTしてROLLBACK | 2回 | 0件 |

2文に分けた場合は、走査の完了を待たずにROLLBACKしました。取り消した計40件の注文、イベント、処理結果は、いずれもDBに残りませんでした。

:::

今度は1件だけ登録し、走査が終わってからCOMMITしました。別の接続でDBを確認すると、**注文は1件、Outboxに未完了の行が1件、処理結果は0件** でした。

Dispatcherは正常終了し、SQSは空です。そこだけ見ると、そもそも注文が入っていないときと区別がつきません。Outboxには、配送が終わっていない注文の記録が残っていました。

## EventBridge Schedulerから同じDispatcherを起動して回収する

次の注文が入れば、その通知で先ほどの1件を拾えます。困るのは、これが **その日の最後の注文** だったときです。

そこで、[EventBridge Schedulerから同じDispatcherを定期的に起動する](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/with-eventbridge-scheduler.html)ようにしました。実行間隔は `rate(1 minute)`、フレックスタイムウィンドウはオフです。検証の効率化のために短周期にしています。また、起動元をログで区別するため、入力に `{"source":"scheduler"}` を指定しました。

未完了のイベントが残っていることを確認してからSchedulerを有効にしました。新しい注文の登録も、Dispatcherの手動起動もせずに待ちます。

![通常試行ではCOMMIT応答の325ms後に走査を終え、送信は1件。強制再現では応答の39ms前に走査が0件で終わり、Schedulerによる再走査を経て48,069ms後に処理が完了した。](/images/rds-aws-lambda-transactional-outbox/delivery-timeline.png)

図の左側は通常の試行です。COMMIT応答から322ms後にSQSへの送信に成功し、543ms後にWorkerが結果を確定しました。

右側では最初の検索が空振りし、COMMIT応答から47.598秒後にSchedulerがDispatcherを起動しました。そこから約471msでWorkerが結果を確定しました。

**4回とも、Schedulerによる定期起動でイベントを回収できました。**

この4件は通常の251件とは別に、意図的に空振りさせたものです。自然に起こる頻度や、Schedulerを常時有効にした場合の待ち時間の上限は分かりません。

結局、定期的にSELECTすることにはなりました。ただ、DBからの通知で拾えたイベントは、次の定期実行を待たずに配送できます。実行間隔を決める目安は、**その日の最後の1件を取りこぼしたときに、どれくらい待てるか** です。

### Scheduler as a Ticker

以前、DjangoでAPSchedulerを使っていた頃、予定どおりにジョブが動かなくて困ったことがあります。それ以来、Schedulerが止まっても処理を再開できるようにしたいと考えています。

今回の構成なら、1分おきの定期実行が10分止まっても、抜けた10回分を順に実行し直す必要はありません。Dispatcherを手動で起動すれば、Outboxに残っている未完了のイベントから処理を再開できます。

何を処理するかはDispatcherに任せ、Schedulerは定期的にきっかけを作ることに徹する。個人的にこれを **Scheduler as a Ticker** と呼んでいます。

## この方式を使うとしたら

### 未完了のイベントがどれだけ滞留しているかを監視する

Lost Wake-upは、Lambdaのエラー数やSQSのメッセージ数だけでは検知できません。私なら、Outboxの **未完了の件数と、最も古い未完了イベントの経過時間** を監視します。

:::details 未完了の件数と最も古い行の経過時間を調べるSQL

```sql
SELECT count(*) AS pending,
       clock_timestamp() - min(created_at) AS oldest_age
FROM poc.outbox
WHERE processed_at IS NULL;
```

`created_at` のデフォルト値は [`now()`](https://www.postgresql.org/docs/17/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT) です。起点は登録トランザクションの開始時刻なので、INSERT前の時間も含みます。

:::

Workerが処理中の行も、COMMITまでは未完了に見えます。また、Outboxの行だけでは、SQSへの送信前か、送信済みでWorkerの処理を待っているのかは分かりません。

滞留が長引いたら、次の順にログを追います。

1. OutboxのイベントIDを使って、Dispatcherの送信ログを探す。
2. SQSが返したメッセージIDを使って、Workerが受信したか、処理結果をCOMMITしたかを確認する。

:::message warning デッドレターキューに移っても再送は止まらない
SQSのメッセージがデッドレターキューに移っても、Outboxの行が未完了なら、Dispatcherは同じイベントIDを再び送信対象にします。
:::

今回のPoCでは、Dispatcherが1回の起動で走査する範囲を最大50ページ（500件）に制限しています。失敗し続けるイベントが先頭にたまると、後続のイベントにたどり着けなくなる可能性があります。こうしたイベントの隔離は未検証です。

### 倉庫のAPIを呼び出す場合

出荷依頼の応答を待つ間は、DBのロックを解放しておきたいところです。今回は未検証ですが、処理中の状態を設ける方法が考えられます。

1. Workerが未処理の行を `processing` に更新し、COMMITする。Dispatcherは処理中の行を飛ばす。
2. Workerが自分で更新した分だけ、トランザクションの外で出荷を依頼する。
3. 倉庫が依頼を受け付けたら処理済みにする。

Workerが途中で落ちた場合に備え、`processing` には期限を設けて再取得できるようにします。

### アプリケーションからDispatcherを呼ぶ選択肢

すべての書き込み元を変更できるなら、アプリケーションからCOMMIT後にDispatcherを呼ぶ方法もあります。INSERT中の応答待ちとCOMMIT前の空振りを避けられますし、COMMIT直後にアプリケーションが落ちても、定期起動で回収できます。

## おわりに

分散システムなんもわからん
