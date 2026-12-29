---
title: "RDS for PostgreSQLのaws_lambda拡張で「能動的Transactional Outbox」を試してみた"
description: 'Outboxに書き込んだら、DBのほうからLambdaを呼んでイベントを送り出せないでしょうか。RDS for PostgreSQLのaws_lambda拡張で試し、書き込みにかかる時間と、EventBridge Schedulerで取りこぼしを回収できるかを確かめました。'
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
:::

## はじめに

突然ですが、[Transactional Outboxパターン](https://docs.aws.amazon.com/ja_jp/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)をご存じでしょうか？

たとえば、以下のようなシステムを考えてみます。

ネットショップで商品を注文すると、注文内容がデータベースに登録されます。
その後、ショップ側のアプリケーションがAmazon SQSに「注文が確定した」というメッセージを送り、これを受け取った倉庫側のシステムが出荷の手配をします。

ところが、注文をDBに登録した直後、SQSにメッセージを送る前にアプリケーションが落ちてしまうと困ります。
お客さんの注文履歴には「注文確定」と出ているのに、倉庫には注文が届いていません。

かといって、先にSQSにメッセージを送ってしまうと、今度は注文の登録に失敗しても出荷の手配が進んでしまいます。

こういうときに使えるのが、Transactional Outboxパターンです。

まず、注文と同じDBに、Outboxと呼ばれるテーブルを用意します。注文を登録するときに、同じトランザクションで「注文が確定した」というイベントもOutboxに書き込んでおきます。
こうすれば、注文が確定した時点で、後からSQSに送るための情報もDBに残っています。

では、Outboxに書き込んだイベントを、いつSQSに送ればよいでしょうか。

たとえば、Outboxを定期的に確認して、新しいイベントがあればSQSに送る。これでよさそうですが、どれくらいの間隔で確認するか、ちょっと悩みます。

10秒おきだと、確認した直後に注文が入った場合、次の確認までほぼ10秒かかります。かといって1秒おきにすると、注文が入らない夜中も毎秒DBに問い合わせることになります。

CDC（Change Data Capture）を使ってDBの変更を検知する方法もあります。ただ、その場合は変更を読み取ってSQSに送る仕組みを別途用意し、運用する必要があります。

PostgreSQLなら [`LISTEN` / `NOTIFY`](https://www.postgresql.org/docs/17/sql-notify.html) も候補に挙がります。こちらは通知を受け取るためにDBとの接続を維持し、切断されたときの復旧方法も考えておく必要があります。

できれば、Outboxを監視するためだけにプロセスを常駐させたくありません。

そこで目を付けたのが、Amazon RDS for PostgreSQLの `aws_lambda` 拡張です。SQLからAWS Lambdaを呼び出せるので、OutboxにINSERTしたタイミングで、イベントを読み出してSQSに送るLambdaを起動できそうです。

この記事では、DBへの書き込みをきっかけに、DB自身が配送処理を呼び出す構成を **能動的Transactional Outbox** と呼びます。

## Lambdaに渡すのは「Outboxを見に来て」という通知だけ

今回は、次のような構成を試しました。

![RDSのaws_lambdaとEventBridge Schedulerが同じDispatcherを起動する。Dispatcherは未完了の行を検索してSQSにイベントIDを送り、Workerが処理結果と完了時刻を同じDBに保存する。](/images/rds-aws-lambda-transactional-outbox/architecture.png)

1. アプリケーションが注文と `OrderCreated` イベントを、同じトランザクションで `orders` と `outbox` に書き込みます。
2. INSERTトリガーが **Dispatcher Lambda** を非同期で呼び出します。DispatcherはOutboxを検索し、すでにCOMMITされていて、まだWorkerの処理が終わっていないイベントのIDをSQSに送ります。
3. **Worker Lambda** はSQSから受け取ったIDを使って、Outboxからイベントを取得します。今回は倉庫への出荷依頼の代わりに、同じDBの別テーブルに注文IDと金額を記録します。

この記事では、DispatcherがイベントIDをSQSに送ることを「送信」と呼びます。**配送完了** とするのは、Workerが処理結果とOutboxの完了時刻を一緒にCOMMITした時点です。

:::message EventBridge Schedulerの必要性
`aws_lambda` を呼ぶのは **注文をCOMMITする前** です。COMMITより先にDispatcherが検索を始めると、その検索では今回のイベントが見えません。図の右上のEventBridge Schedulerは、そんなときに同じDispatcherをもう一度呼ぶために置いています。
:::

注文をROLLBACKしても、呼び出したLambdaまで取り消すことはできません。そこで、トリガーがDispatcherに渡すのは次の2項目だけです。

```json
{
  "source": "outbox",
  "wake_id": "cf2b2790-73b9-451f-890f-546c4d3aaa5a"
}
```

`wake_id` はDBの通知とLambdaのログを突き合わせるためのIDです。イベントIDは渡しません。何を送るかは、Dispatcherが別のDB接続からOutboxを読んで決めます。ROLLBACKされた注文のイベントは検索結果に含まれません。

この仕組みなら、注文AをCOMMITしたのにDispatcherが起動しなかった場合でも、次の注文Bの通知をきっかけに、取り残されたAのイベントを拾えます。

## DBからの通知だけで、どこまで配送できたか

まず、この構成で注文を1件ずつ登録してみました。東京リージョンで、RDS for PostgreSQL 17（db.t4g.small）とPython 3.13のLambda（256MB）を使っています。

ただ、注文BのついでにAも拾えてしまうと、Aの通知だけで配送できたのか分かりません。そこで、EventBridge Schedulerを無効にして、1件の配送が終わるまで次の注文を入れないようにしました。

配送時間は、注文登録用のLambdaがDBからCOMMITの応答を受け取ってから、Workerが処理結果をCOMMITした直後にログを出すまでの時間です。

| 登録件数 | その注文の通知だけで配送できた件数 | 配送時間の中央値 | p95 |
|---|---:|---:|---:|
| 初回の1件 | 1/1 | 12,955.1ms | — |
| 50件 | 50/50 | 471.6ms | 542.7ms |
| 100件・1回目 | 100/100 | 470.2ms | 530.0ms |
| 100件・2回目 | 100/100 | 466.2ms | 558.4ms |
| 全件 | 251/251 | 469.6ms | 544.0ms |

**251件とも、その注文の通知だけで配送できました。**

最初の1件だけは約13秒かかっています。Dispatcherの起動ログが出るまでに約2秒、そこからWorkerが結果を確定するまでにさらに約11秒です。ログを追ってみましたが、原因までは分かりませんでした。

:::details その注文の通知で配送されたことをどう確かめたか

1. 書き込み側の `NOTICE` とDispatcherのログを `wake_id` で結ぶ。
2. そのDispatcherのリクエストIDから、送信したイベントIDとSQSが返したメッセージIDを調べる。
3. 同じメッセージIDを受け取ったWorkerを特定し、取得とCOMMITのログを追う。
4. 別接続から対象のイベントを照会し、完了時刻が入り、注文IDと金額の一致する結果がちょうど1件あることを確認する。

たとえば、表の「100件・1回目」の最初の注文では、COMMIT応答から43ms後にDispatcherが起動しました。SQSへの送信成功は322ms後、走査終了は325ms後です。Workerは388ms後に同じメッセージIDを受け取り、543ms後に結果を確定しました。

注文登録用のLambdaが呼び出し元に応答してから約30秒待っても配送完了を確認できなければ、Schedulerを有効にするようにしていました。今回は一度も出番がありませんでした。

:::

別々のLambdaで記録した時刻を使っているので、配送時間は概算です。注文を並行して登録したときの性能や、定期ポーリングとの速度差は測っていません。

## 注文を書き込む側はどれだけ待つのか

先ほどの約470msは、注文をCOMMITした後の話です。
トリガーからLambdaを呼ぶのはその前なので、注文の登録自体にかかる時間も気になります。

そこで通知用のトリガーだけを無効にして、同じ件数の注文を登録してみました。1件ごとに書き込み時間を測ったあと、Dispatcherを手動で起動し、配送を待って次の注文を入れています。

通知あり・なしの両方で初回の1件を除き、それぞれ250件（50件、100件、100件）を比較しました。DBへの接続時間は含めず、注文登録側の単調時計で測っています。

| 計測区間 | 通知なしの中央値 | 通知ありの中央値 | 通知なしのp95 | 通知ありのp95 |
|---|---:|---:|---:|---:|
| OutboxへのINSERT | 2.85ms | 52.07ms | 10.66ms | 85.76ms |
| COMMIT呼び出し | 2.72ms | 1.53ms | 9.45ms | 3.09ms |
| トランザクション全体 | 11.84ms | 60.64ms | 28.76ms | 98.68ms |

トランザクション全体の中央値は、**通知ありのほうが約50ms長くなりました。** OutboxへのINSERTだけを見ても、ほぼ同じ差が出ています。

![書き込み時間の累積分布。50ms以内に完了した割合は通知なし98.8%、通知あり13.6%。](/images/rds-aws-lambda-transactional-outbox/write-latency.png)

50ms以内に書き込みが終わったのは、通知なしでは250件中247件、通知ありでは250件中34件でした。

非同期呼び出しにしたので、Dispatcherの実行が終わるまで待つ必要はありません。それでもトリガーからLambda APIを呼び出し、[リクエストを受理したという202応答](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/invocation-async.html)が返るまでは、OutboxへのINSERTが終わりません。

同じトランザクションで在庫数をUPDATEしてからOutboxに書き込む場合は、[在庫の行ロック](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS)を持ったままこの応答を待ちます。

ただし、今回は注文ごとにDBに接続し直しています。また、測定は「通知あり」「通知なし」の順に行いました。

ちなみに、通知を有効にしたまま、同じトランザクション内で5行ずつ2回INSERTしてみたところ、1文目が61.5ms、2文目が25.6msでした。もう一度試すと57.2msと18.4ms。

試したのは2回だけですが、どちらも2文目のほうがずいぶん速く終わりました。先ほどの約50msは、注文ごとにDBに接続し直したときの中央値の差です。INSERTのたびに一律で約50ms余計にかかるとは言えません。

## INSERTトリガーからaws_lambdaを呼び出す

では、そのINSERTの中で何をしているのか、実際のSQLを見てみます。

:::details NAT Gatewayを置かずにRDSからLambdaを呼ぶための設定

RDSをプライベートサブネットに配置し、Lambdaも同じVPCのプライベートサブネットに接続しました。

| 通信 | 今回の設定 |
|---|---|
| RDS → Lambda API | LambdaのインターフェイスVPCエンドポイントを作成。プライベートDNSを有効化し、DBのセキュリティグループからTCP 443を許可 |
| Dispatcher・Worker → RDS | Lambda側からDBへTCP 5432を許可。関数ごとにDBユーザーを分け、IAM DB認証で接続 |
| Dispatcher → SQS | SQSのインターフェイスVPCエンドポイントを作成。Dispatcherの実行ロールに対象キューへの送信を許可 |

RDSには、対象のDispatcherに対する `lambda:InvokeFunction` を許可したIAMロールを `Lambda` 機能用に関連付けました。LambdaのVPCエンドポイントを使うため、DBパラメータグループの **`rds.custom_dns_resolution` を `1`** にしています。

検証用LambdaはDB初期化と注文登録を兼ね、Secrets ManagerのVPCエンドポイント経由でマスターユーザーの接続情報を取得します。

[RDS for PostgreSQL DBインスタンスからAWS Lambda関数を呼び出す](https://docs.aws.amazon.com/ja_jp/AmazonRDS/latest/UserGuide/PostgreSQL-Lambda.html)

:::

### 1行以上を追加するINSERT文につき1回、Dispatcherの起動を要求する

1文で10行INSERTしても、同じテーブルを検索するDispatcherを10回起こす必要はありません。そこで `FOR EACH STATEMENT` を使います。試験用の処理を省いたのが次のSQLです。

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

文単位のトリガーは、INSERTした行が0件でも呼ばれます。そこで、[`REFERENCING NEW TABLE`](https://www.postgresql.org/docs/17/sql-createtrigger.html) で今回追加した行を参照できるようにして、0件ならそのまま戻ります。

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

この例外処理では警告を残して注文の登録を続けます。イベントが残れば、次の走査で拾えるためです。上のSQLでは省略していますが、応答のステータスコードが202以外の場合も警告を記録します。

ただし、ARNの取得は例外処理の外にありますし、[`WHEN OTHERS` で捕捉できない例外](https://www.postgresql.org/docs/17/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING)もあります。IAMでInvokeを拒否した場合の挙動は未検証です。

## Outboxの行をいつ処理済みにするか

[AWSの実装例](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)ではSQSへの送信に成功したらOutboxの行を削除します。今回は倉庫側の処理がどこまで済んだかも追いたかったので、Workerが結果を確定するまで、送信済みの行も未完了として残します。

### Dispatcherは、他のDispatcherが送信中の行を飛ばす

```sql
SELECT id, created_at
FROM poc.outbox
WHERE processed_at IS NULL
ORDER BY created_at, id
LIMIT 10
FOR UPDATE SKIP LOCKED;
```

未完了の行を対象に `(created_at, id)` の部分インデックスを作り、10件ずつ取得します。1ページを1トランザクションとし、取得した行をロックしたままSQSからの応答を待ちます。別のDispatcherは [`SKIP LOCKED`](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE) でその行を飛ばします。

`SendMessageBatch` は [HTTP 200でも一部のメッセージの送信に失敗することがあります](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_SendMessageBatch.html)。バッチ内の各メッセージに付けたIDが1つでも応答の `Successful` から抜けている場合や、`Failed` に1件でもエラーがある場合は、Dispatcherで例外を投げます。DBをROLLBACKしても、SQSが受け付けた分は取り消せません。

送信後も `processed_at` はNULLです。同じ10件を繰り返し送らないよう、2ページ目以降は前ページ末尾の `(created_at, id)` より後ろを検索します。次の起動では、前回飛ばした行を拾うために先頭から読み直します。

`ORDER BY` はページを進めるための指定です。[SQS Standard](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html) でも配送順は保証されません。今回は注文ごとにイベントは1件で、注文確定と取消を順に届ける要件は扱っていません。

### Workerは受信したバッチから未完了の行を一括で取得する

今回は検証を簡単にするため、Workerの業務処理はOutboxと同じDBへのINSERTだけにしました。倉庫のAPIを呼び出すような外部I/Oは想定していません。そこで、イベントの取得から処理完了の記録までを1つのトランザクションにまとめています。

受信したイベントIDの重複を除き、psycopgから `%s` にUUIDの配列を渡します。

```sql
UPDATE poc.outbox
SET processed_at = clock_timestamp()
WHERE processed_at IS NULL
  AND id = ANY(%s::uuid[])
RETURNING id, event_type, payload;
```

このUPDATEで取得した行は、結果を登録してCOMMITするまでロックします。ここで `processed_at` に入れるのは仮の時刻です。

1. `UPDATE … RETURNING` で返ってきた行だけを処理する。
2. 検証用の結果テーブルにイベントID、注文ID、金額を登録する。
3. 取得した行の `processed_at` を処理終了時刻で一括更新し、結果と一緒にCOMMITする。

処理の途中で例外が起きれば、最初のUPDATEも結果の登録もまとめてROLLBACKされます。取得できなかったIDは別途照会し、処理済みならスキップし、存在しなければ異常として扱います。

Workerでも `SKIP LOCKED` を使いたくなりますが、ロックされているだけで処理済みと判断するわけにはいきません。

[`READ COMMITTED` で同じ行へのUPDATEが競合すると](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED)、後から来たWorkerはもう一方の処理が終わるのを待ちます。
先に処理を始めたWorkerがCOMMITすれば、待っていたWorkerが条件を判定し直す頃には、もう `processed_at` に時刻が入っています。ROLLBACKすれば、待っていたWorkerがその行を取得できます。

ロック待ちがタイムアウトした場合はWorkerをエラーで終了させ、SQSからの再配送を待ちます。

:::message alert
実際に出荷を依頼するなら、たとえばWorkerが `UPDATE … RETURNING` で未処理の行を `processing` に変更した時点で、いったんCOMMITする方法も考えられます。Dispatcherは処理中の行を飛ばし、Workerは自分が更新できた分だけ、トランザクションの外で出荷を依頼します。倉庫が依頼を受け付けたら、改めて処理済みにします。

ただし、Workerが途中で落ちると `processing` のままなので、期限を設けて再取得できるようにしておきます。倉庫が依頼を受け付けた直後にWorkerが落ちることもあるので、倉庫側でもイベントIDなどで同じ依頼を判別し、二重出荷を防ぐ必要があります。
:::

### Dispatcherの再送とSQSの再配送

Dispatcherがロックを解放してからWorkerがUPDATEするまでに、別のDispatcherが同じイベントIDを送ることがあります。この場合、SQSのメッセージIDは別々です。

Dispatcherは、Workerがロックしている行を飛ばします。ただし、WorkerがROLLBACKすると、その行は再び送信対象に戻ります。

今回試したのは、**SQSから同じメッセージが再配送される場合**です。Dispatcherからの再送を止め、WorkerがCOMMITする前と後で、それぞれ例外を起こしました。

| 例外を起こしたタイミング | 再配送された件数（各2回の合計） | 再配送時のUPDATEの結果 |
|---|---:|---|
| 最初の結果を登録した後、COMMITする前 | 14件 | 14件を再取得し、結果を各1件確定 |
| COMMITした後、Lambdaが応答する前 | 11件 | 取得は0件。既存の結果と完了時刻も変化なし |

:::details SQSの再配送を確認したときの条件とバッチの内訳

各試験ではSchedulerを無効にし、注文を10件ずつ登録しました。トリガーで起動したDispatcherの最初の検索結果が0件だったことを確認してから、注文とイベントをCOMMITしました。その後、手動でDispatcherを1回だけ起動しました。

Workerのタイムアウトは30秒、[SQSの可視性タイムアウトは180秒](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/services-sqs-configure.html)です。部分バッチ応答は使っていないので、例外が発生すると[受信したバッチ全体が再配送の対象になります](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/services-sqs-errorhandling.html)。下の表で太字にしたのが、例外を起こしたバッチです。

| 例外を発生させた位置 | 初回の受信件数 | 再受信件数 | 再受信時のUPDATEで取得した件数 |
|---|---|---|---:|
| COMMIT前・1回目 | **8** ＋ 2 | 6 ＋ 2 | 8 |
| COMMIT前・2回目 | **6** ＋ 4 | 3 ＋ 3 | 6 |
| COMMIT後・1回目 | 3 ＋ **7** | 1 ＋ 6 | 0 |
| COMMIT後・2回目 | 6 ＋ **4** | 4 | 0 |

約180秒後、同じメッセージIDで受信回数が1から2に増えました。最初の8件は6件と2件に分かれて戻ってきました。

同じイベントを2回処理したら結果も2件残るように、結果テーブルのイベントIDには一意制約を付けていません。各試験で、注文IDと金額が一致する結果がイベントごとに1件ずつあることを確認しました。

:::

## Dispatcherが早く起動しすぎるとどうなるか

先ほどはWorkerが失敗しても、SQSがもう一度メッセージを届けてくれました。そもそもSQSに届いていなかったらどうでしょうか。

`AFTER INSERT` の `AFTER` は、あくまでINSERTの後です。
PostgreSQLでは [`AFTER` トリガーも、そのSQLを実行したトランザクションの一部](https://www.postgresql.org/docs/17/trigger-definition.html)なので、Lambdaを呼び出す時点では、注文もOutboxの行もまだCOMMITされていません。

つまり、Dispatcherが早く動きすぎると、次のような順序になり得ます。

1. `orders` に注文を1件、`outbox` にイベントを1件INSERTする。
2. トリガーからの通知でDispatcherが起動する。
3. 別のDB接続から検索すると、まだ対象行が見えない。ほかに未完了行がなければ0件で走査が終わる。
4. 書き込み側が注文とイベントをCOMMITする。

検索結果が0件でも、Dispatcherはそのまま正常終了します。Lambdaからすれば再試行する理由がありませんし、SQSには再配送するメッセージがありません。

ここでポイントになるのは、DispatcherがSELECTを始めた時点で、イベントがすでにCOMMITされていたかどうかです。今回の分離レベル（`READ COMMITTED`）では、検索中にCOMMITされても、そのSELECTでは新しい行を取得できません。

このように、**通知を受けたDispatcherがCOMMIT前に検索を始めたために、後から確定したイベントが取り残される**ことを、ここではLost Wake-upと呼びます。

### COMMITの前に走査が終わる状況を作る

実は、先ほどの251件のうち2件は、COMMITの応答より約82ms早くDispatcherの起動ログが出ていました。ところが、どちらも最初の検索でイベントを拾えています。Dispatcherの起動時刻だけでは、SELECTを始めたときに行が見えていたかどうかは分かりません。

そこで、検証用のテーブルを使って、検索が終わるまでCOMMITを待つことにしました。

1. 書き込み側は注文とイベントをINSERTし、トランザクションを開いたままにする。
2. Dispatcherは別のDB接続でOutboxを検索し、試験用テーブルに送信件数とリクエストIDを記録してCOMMITする。
3. 書き込み側はその記録を読み、送信が0件だったことを確認してから、注文とイベントをCOMMITする。

書き込み側がOutboxに追加した行は、COMMITするまでDispatcherから見えません。一方、DispatcherがCOMMITした走査記録は、書き込み側の次のSELECTから見えます。[`READ COMMITTED` ではSQL文ごとにスナップショットを取り直す](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED)ためです。

:::details 走査の完了を確認するためのテーブルと検証コード

```sql
CREATE TABLE poc.scans (
    wake_id uuid PRIMARY KEY,
    request_id text NOT NULL,
    sent integer NOT NULL,
    finished_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
```

走査記録を検索するためのIDは、書き込み側でINSERT前に決めておきたいところです。トリガーが通知IDを生成するのはINSERT時なので、試験時だけ通知に `probe` という試験IDを追加します。Dispatcherはこの `probe` の値を `poc.scans.wake_id` に記録します。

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

まず、Outboxに1文で10行INSERTし、Dispatcherの走査が終わるのを待ってからROLLBACKしました。SQSへの送信は0件で、DBには注文もイベントも処理結果も残りませんでした。

:::details INSERTした行数と文の数を変えたときの通知回数

各ケースを2回ずつ試しました。

| 入力 | 1試行あたりのInvoke受理 | SQS送信 |
|---|---:|---:|
| 0行をINSERT | 0回 | 0件 |
| 10行を1文でINSERTしてROLLBACK | 1回 | 0件 |
| 5行ずつ2文でINSERTしてROLLBACK | 2回 | 0件 |

1文で10行INSERTしたときは走査の完了を待ってから、2文で5行ずつINSERTしたときは走査の完了を待たずにROLLBACKしました。取り消した計40件について、注文、イベント、処理結果はいずれも残りませんでした。

:::

今度は1件だけ登録し、同じように走査が終わるのを待ってからCOMMITしました。

別の接続でDBを確認すると、**注文は1件、Outboxに未完了の行が1件、処理結果は0件**。イベント自体は残っています。ただ、この後に誰もOutboxを読みに来なければ、いつまで待ってもイベントIDはSQSに送られません。

## EventBridge Schedulerから同じDispatcherを起動して回収する

次の注文が入れば、その通知をきっかけに先ほどの1件を拾えます。困るのは、これがその日の最後の注文だったときです。次の注文は明日の朝かもしれません。

未完了のイベントを探してそのIDをSQSに送るのは、もともとDispatcherの仕事です。

注文が入らない間も **ときどき同じDispatcherを呼び出せば**、この1件のために別のプロセスを常駐させずに済みそうです。

そこで、[EventBridge Schedulerのターゲットに同じDispatcherを指定](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/with-eventbridge-scheduler.html)しました。試験では `rate(1 minute)` でフレックスタイムウィンドウをオフにし、起動元をログで区別するために `{"source":"scheduler"}` を渡しています。

先ほどのイベントがOutboxに未完了のまま残っているのを確認して、Schedulerを有効にしました。あとは新しい注文も入れず、Dispatcherを手動で起動することもせずに待ちます。

![通常試行ではCOMMIT応答の325ms後に走査を終え、送信は1件。強制再現では応答の39ms前に走査が0件で終わり、Schedulerによる再走査を経て48,069ms後に処理が完了した。](/images/rds-aws-lambda-transactional-outbox/delivery-timeline.png)

右側の例では、COMMIT応答から47.598秒後にScheduler経由でDispatcherが起動し、そこから約471msでWorkerが結果を確定しました。

**4回とも、DBからの通知で取りこぼしたイベントを、Schedulerによる定期起動で回収できました。**

この4件は通常の251件とは別に、わざと取りこぼしたものです。自然に起こる頻度や、Schedulerを常時有効にした場合の待ち時間の上限は分かりません。

結局、定期的にSELECTすることにはなりました。ただ、DBからの通知でイベントを拾えれば、次の定期実行を待たずに配送できます。

では、Schedulerで何分おきにDispatcherを起動するか。**その日の最後の1件を取りこぼしたときに、どれくらい待てるか** が、間隔を決める目安になりそうです。

### Scheduler as a Ticker

以前、DjangoでAPSchedulerを使っていた頃、予定時刻になってもジョブが動かないことがたびたびあり、ずいぶん悩みました。原因を追いたくても、そもそも動いていないジョブのログは残りません。

同じ頃に使っていたQuartzの印象はよかったのですが、どのSchedulerを使うにせよ、**そもそもSchedulerは止まり得る**という前提で設計したいと思うようになりました。

たとえば、1分周期のSchedulerが10分止まっても、抜けた10回分を順に実行し直す必要はありません。原因を調べながら、Dispatcherを手動で起動して残った注文を回収できます。定期起動の仕組みを入れ替えても、処理の中身は変わりません。

何を処理するかはDispatcherに任せて、Schedulerは定期的にきっかけを作ることに徹する。個人的にこれを **Scheduler as a Ticker** と呼んでいます。

## この方式を使うとしたら

Lost Wake-upを再現したとき、Lambdaにはエラーがなく、SQSにもメッセージはありませんでした。運用するなら、**一番古い未完了のイベントが、何分前からOutboxに残っているか** を見ておきたいです。

:::details 未完了の件数と最も古い行の経過時間を調べるSQL

```sql
SELECT count(*) AS pending,
       clock_timestamp() - min(created_at) AS oldest_age
FROM poc.outbox
WHERE processed_at IS NULL;
```

`created_at` のデフォルト値は [`now()`](https://www.postgresql.org/docs/17/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT) です。起点は登録トランザクションの開始時刻なので、INSERT前の時間も含みます。

:::

このSELECTでは、Workerがロックして処理している行もCOMMITまでは未完了に見えます。滞留が長引いたら、同じイベントIDがSQSに送られたか、Workerが受け取ったかをログで追います。

SQSのデッドレターキューにメッセージが移っても、Outboxの行が未完了のままなら、Dispatcherは次の走査で同じイベントIDを再び送信対象にします。

今回のPoCでは、Dispatcherが1回の起動で走査する範囲を最大50ページ（500件）に制限しています。そのため、処理に失敗し続けるイベントが大量に滞留すると、後続のイベントにたどり着けなくなる可能性があります。

こうしたイベントの隔離については、今回の検証対象から外しています。

すべての書き込み元を変更できるなら、アプリケーションからCOMMIT後にDispatcherを呼ぶ方法もあります。INSERT中の応答待ちとCOMMIT前の空振りを避けられますし、COMMIT直後にアプリケーションが落ちても、定期起動で回収できます。

## おわりに

今回は、Outboxにイベントを書き込んだタイミングで、RDS for PostgreSQLの `aws_lambda` 拡張からLambdaを呼び出してみました。

1件ずつ登録した251件は、すべてDBからの通知だけで配送できました。

早く見に来てほしくてLambdaを呼んだのに、早く来すぎるとまだ行が見えない、というのが面白いところです。
その場合もEventBridge Schedulerから同じDispatcherを呼べば回収できたので、Outboxを読むためだけにプロセスを常駐させずに済みました。

ただ、注文を書き込むトランザクションの所要時間は、中央値で約12msから約61msに延びました。実際に使うとなると、ここはちょっと悩みます。

今回は注文のたびにDBに接続し直していました。今度はコネクションプールを使って接続を再利用した場合に、この差がどれくらい残るのか試してみたいです。
