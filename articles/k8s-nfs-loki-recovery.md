---
title: "自宅k8sの大掃除"
description: '自宅のk8sでGrafanaとPrometheusが見られなくなった。大量に残ったEvictedなPod、NFSサーバの起動失敗、LokiのCrashLoopBackOffを順に調べたときの備忘録。'
date: '2027-01-02T17:45:00.000+09:00'
emoji: "🧹"
type: "tech"
topics:
  - Kubernetes
  - Grafana
  - Prometheus
  - Loki
  - NFS
published: true
---
:::message
この記事は[個人ブログに掲載している記事](https://me.milkcocoa.info/articles/k8s-nfs-loki-recovery)のミラーです。

**初稿執筆日：2027年1月2日**

記事内の情報は執筆時点のものです。

個人ブログの記法に従っているため、Zennでは表示が崩れることがあります。その場合は、上記リンクから個人ブログをご覧ください。
:::

## はじめに

年が明けて、[以前自宅のk8sに入れたGrafanaとPrometheus](https://zenn.dev/milkcocoa0902/articles/install-grafana-on-k8s)の様子を見てみた。  
ちなみに、このときに証明書エラーが発覚した。

```bash
kubectl get pods -n prometheus
```

GrafanaのPodが永遠に主張してくる。

```text
NAME                                  READY   STATUS                        AGE
prometheus-grafana-55fc6b8d58-jn9sj   0/3     Init:0/1                      2m43s
prometheus-grafana-66d9f95ffc-224st   0/3     Init:ContainerStatusUnknown   32d
prometheus-grafana-66d9f95ffc-22cbz   0/3     Error                         49d
prometheus-grafana-66d9f95ffc-22fs7   0/3     Init:ContainerStatusUnknown   49d
...
```

数えてみたところ、4800くらいあった。Grafanaのレプリケーション数は1だし、物理的にもこんなにあるのはおかしい。。。

とりあえず掃除しよう。  
新年早々、Codexと一緒に自宅の監視環境を復旧することになったので、次回の自分向けにメモしておく。

## 棚卸ししてみる
年が明けて、大掃除の始まり。あと360日くらい待ってほしい。

まず、終了済みのPodを除いてみる。

```bash
kubectl get pods -n prometheus \
  --field-selector='status.phase!=Failed,status.phase!=Succeeded'
```

これで8個になった。気になるところだけ抜粋するとこんな感じ。

```text
NAME                                                 READY   STATUS
prometheus-grafana-55fc6b8d58-jn9sj                  0/3     Init:0/1
prometheus-grafana-66d9f95ffc-v9pdt                  2/3     Unknown
prometheus-prometheus-grafana-kube-pr-prometheus-0   1/2     Running
```

Prometheusは一見動いていそうだけど、よく見ると `1/2`。

一方、さっき非表示にしたやつも気になるので、終了理由を集計してみた。

```bash
kubectl get pods -n prometheus --no-headers \
  -o custom-columns='PHASE:.status.phase,REASON:.status.reason' |
  sort | uniq -c | sort -rn
```

```text
3345 Failed      Evicted
1441 Succeeded   <none>
   7 Running     <none>
   1 Pending     <none>
```

`kubectl get pods` の `STATUS` 欄に出てくる文字列と、[PodのPhase](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-phase)は別物。今回 `Init:ContainerStatusUnknown` と出ていたPodも、調べてみると `Failed` だった。

```bash
kubectl get pods -n prometheus --field-selector=status.phase=Failed \
  -o custom-columns='MESSAGE:.status.message' | head
```

```text
Pod was rejected: The node had condition: [DiskPressure].
The node was low on resource: ephemeral-storage. Threshold quantity: 5025263815, available: 3458360Ki.
```

このうち、`ephemeral-storage` のメッセージに出ている数字は、空き容量がしきい値を下回ったときのもの。このときはPodが退避されては作り直されていたらしい。

### 余談。DiskPressureが出たらinodeも見る

実はつい最近も、うちのワーカーノードが `DiskPressure` を報告していたことがある。

そのときはPHP2Shell対策のアップデートが降ってきたあと、PHPのセッションファイルを掃除するsession cleanerが動かなくなっていた。古いセッションファイルが消えずにどんどん溜まって、とうとうinodeを使い切ってしまった。

ディスクに何GiB空きがあろうが、inodeを使い切ると新しいファイルを作れない。しかも、[kubeletは空き容量と空きinode数のどちらが不足しても `DiskPressure` を報告する](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/#node-conditions)。

というわけで、次にワーカーノードで `DiskPressure` が出たら、この2つをセットで見る。

```bash
df -h / /var
df -i / /var
```

うちでは `/` と `/var` が別のファイルシステムなので両方確認する。`df -h` の `Avail` に余裕があっても、`df -i` の `IFree` が0なら、新しいファイルが作れない。いくら大きなファイルを1つ消したところで空くinodeはせいぜい1つ。こういうときは、小さいファイルが大量にある場所を探したほうが早い。

さて、今回一覧に残っていたPodはだいたい1か月以上前のもの。今は `/var` に10GiBほど空きがあるし、`DiskPressure` も `False` になっている。  
では、今のGrafanaとPrometheusは何を待っているのか。

## 自分自身からの応答を待っていた

GrafanaとPrometheusのPodが、どちらも12月23日の15時半ごろにReadyでなくなっていた。ほぼ同時なので、共通で使っているものを調べる。

```bash
kubectl get pvc -n prometheus
kubectl get pv -o custom-columns='NAME:.metadata.name,SERVER:.spec.nfs.server,PATH:.spec.nfs.path'
```

うちでは、ワーカーノードのZFS上にデータを置いて、NFSで公開している。GrafanaとPrometheusのPodが動いているのも、このワーカーノード。つまり、**自分のディスクにあるファイルを、自分が公開しているNFS経由で読んでいる**。

ノードは `Ready` だし、SSHでも普通に入れた。そこで `uptime` を実行してみる。

```text
load average: 3694.89, 3625.22, 3441.39
```
こんなぶっ飛んだload averageは初めて見た......。4コアでもこんな数字出るんだ。  

でも、その割には普通にSSHもできるし、CPU負荷とかではなさそう。  
作業用PCでもGhosttyをio_uringとかにするとハイロードになることがあるし、今回もIOまわりかも。

```bash
ps -eLo state=,comm= | awk '$1=="D"' | sort | uniq -c | sort -rn | head
```

```text
3705 D kubelet
   5 D prometheus
   1 D mount.nfs
   1 D influxd
   1 D grafana
```

I/O待ちなどで `D` 状態になっているスレッドを数えたら、kubeletだけで3,705本あった。NFSサーバ側のログを見てみる。

```bash
systemctl status nfs-server
sudo journalctl -u nfs-server --no-pager -n 30
sudo journalctl -k --grep='nfs: server' -n 10
```

```text
Dec 23 06:29:50 rpc.nfsd: error starting threads: errno 12 (Cannot allocate memory)
Dec 23 06:29:50 systemd: nfs-server.service: Failed with result 'exit-code'.
```

ログはUTCなので、日本時間だと12月23日の15時29分50秒。GrafanaとPrometheusがReadyでなくなった時間とほぼ一致する。カーネルログにも自分自身のIPアドレス宛てに `not responding, still trying` が出ていた。

ちなみに、この状態でもTCPの2049番ポートはLISTENしていた。ポートが開いているところまで確認して満足しなくてよかった。

NFSサーバが再起動の際にメモリを確保できなかったところまでは分かった。なぜそのとき確保できなかったのかは不明。

今回の環境で、NFSサーバの状態を確認して起動する手順は以下の通り。ZFSのプールが `ONLINE` であることとメモリの空きを確認してから、起動に失敗していたサービスを起こす。

```bash
sudo zpool status
free -h
sudo systemctl start nfs-server
systemctl status nfs-server
sudo exportfs -v
```

NFSが復旧したあとにもう一度Podを見ると、Grafanaは `3/3`、Prometheusは `2/2` になっていた。


### 証明書エラーは関係あるか
結論としては、関係なかった。  

元日の朝には `kubectl get nodes` で認証エラーも出ていた。証明書の期限を確認したときのメモを見返したら、確かに12月23日。気になったので、全部日本時間に揃えて並べてみた。

| 2026年12月23日（JST） | 起きたこと |
| --- | --- |
| 15:29:50 | NFSサーバの起動に失敗 |
| 15:30:23 | PrometheusのPodがReadyでなくなる |
| 15:31:01 | GrafanaのPodがReadyでなくなる |
| 23:46:27 | 手元の `kubectl` が使うクライアント証明書の有効期限 |

偶然おなじ日に別々の障害が起きていたことはわかったが、今回の障害のほうが先に発生している。

## 大掃除の始まり

Grafana以外にも、対象のNFSを使用しているPodがある。  
そのため、ほかのNamespaceにも同じようなPodが残っているかもしれない。ついでに調べておく。Jobの実行履歴まで消したくないので、何が作ったPodなのかも一緒に見る。

```bash
kubectl get pods -A --no-headers \
  -o custom-columns='NS:.metadata.namespace,PHASE:.status.phase,OWNER:.metadata.ownerReferences[0].kind,NAME:.metadata.ownerReferences[0].name' |
  awk '$2=="Failed" || $2=="Succeeded"' |
  sort | uniq -c | sort -rn
```

今回残っていたのは全部ReplicaSetが作ったPodだった。Namespaceごとにまとめるとこうなる。

| Namespace | Failed | Succeeded | 合計 |
| --- | ---: | ---: | ---: |
| prometheus | 3,345 | 1,441 | 4,786 |
| default | 1,749 | 0 | 1,749 |
| loki | 1,404 | 0 | 1,404 |
| metallb-system | 621 | 981 | 1,602 |
| cloudflared | 443 | 916 | 1,359 |
| 合計 | 7,562 | 3,338 | 10,900 |

まず `prometheus` で実行したコマンドがこちら。

```bash
kubectl delete pods -n prometheus --field-selector=status.phase=Failed --wait=false
kubectl delete pods -n prometheus --field-selector=status.phase=Succeeded --wait=false
```

この条件だと指定したNamespace内の該当するPodを全部消すので、ほかの環境で実行する場合は対象を確認してからどうぞ。

残りの4つも同様に掃除した。ようやく `kubectl get pods -A` の結果が一画面に収まるようになった。

```text
NAMESPACE   NAME     READY   STATUS             RESTARTS
loki        loki-0   1/2     CrashLoopBackOff   4378
```

まだいた。。。

## Lokiは何で落ちているのか

```bash
kubectl logs -n loki loki-0 -c loki --previous --tail=100
```

長いので、気になるところだけ抜粋。

```text
failed to open existing index file /var/loki/tsdb-cache/index_20760/1793730636-loki-0-1751457768952187944.tsdb, removing the file and continuing without it to let the sync operation catch up
err="mmap, size 0: invalid argument"
file-name=1793730636-loki-0-1751457768952187944.tsdb.gz msg="downloaded file"
msg="sync failed, retrying it" err=EOF
msg="failed to initialize table, cleaning it up" table=index_20760 err=EOF
error initialising module: store
```

`tsdb-cache` というくらいだし、キャッシュを消せば直りそうな気もする。が、よく読むとLoki自身が既に消している。しかも、ダウンロードした直後に `EOF` になっている。

うちのLokiは `3.5.0` で、TSDBの保存先は `filesystem`。`/var/loki` にマウントしているPVCをたどって、NFSサーバ上で同じ名前のファイルを探してみた。

```bash
PV=$(kubectl get pvc -n loki storage-loki-0 -o jsonpath='{.spec.volumeName}')
kubectl get pv "$PV" -o jsonpath='{.spec.nfs.server}{" "}{.spec.nfs.path}{"\n"}'
```

ここで分かったディレクトリにNFSサーバ側で移動してから、以下を実行する。

```bash
file=1793730636-loki-0-1751457768952187944.tsdb
find chunks/index tsdb-cache index -type f -name "$file*" -printf '%s %p\n'
```

ファイル名が長いので、共通部分を `<file>` と書くとこんな感じ。

```text
   0 chunks/index/index_20760/<file>.gz
   0 tsdb-cache/index_20760/<file>
1094 index/multitenant/index_20760/<file>
 613 index/multitenant/index_20760/<file>.temp
```

ダウンロード元が0バイト。エラーログは嘘をついていなかった。

ちなみに、保存元のファイルの更新日時は日本時間で2026年11月4日 03:36:22だった。NFSサーバの起動に失敗した12月23日より、ひと月半ほど前のこと。なぜ0バイトになったのかは分からなかった。  

### 復旧する

同じ秒に更新された `.temp` が残っている。これを利用して復元できそうなので、試してみる。

```bash
src="index/multitenant/index_20760/$file"
gzip -t < "$src.temp"
gzip -dc < "$src.temp" | cmp - "$src"
```

gzipとして正常に展開できたし、展開した結果も手元の1,094バイトのファイルと完全に一致した。

ファイルを入れ替える前に、StatefulSetのレプリカ数を一旦0にしたほうが不整合が起きないはず。  
念の為、設定を確認してみる。

```bash
kubectl get statefulset -n loki loki \
  -o jsonpath='{.spec.persistentVolumeClaimRetentionPolicy}{"\n"}'
kubectl get pv "$PV" -o jsonpath='{.spec.persistentVolumeReclaimPolicy}{"\n"}'
```

```text
{"whenDeleted":"Delete","whenScaled":"Delete"}
Delete
```

**危ない。**

この設定だと、[スケールダウンしたPodに紐づくPVCは削除される](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/#persistentvolumeclaim-retention)。しかもPVのReclaim Policyも `Delete`。

ということで、ファイルだけ入れ替えた。  

あとは、次の再起動で正常稼働をするかどうか祈りながら、5分程待つ。  

```bash
kubectl get pods -n loki -w
```

```text
NAME     READY   STATUS    RESTARTS
loki-0   2/2     Running   4380
```

起きた。

## ところで、負のデータって何？

念のためログを見たら、今度は毎秒こんなエラーが出ている。

```text
level=error caller=push.go:202 msg="negative structured metadata bytes received" size=0
```

[Loki 3.5.0のコード](https://github.com/grafana/loki/blob/v3.5.0/pkg/loghttp/push/push.go)を見ると、構造化メタデータのサイズが `size > 0` の場合にカウンタを更新し、それ以外はこのエラーを出していた。メタデータを付けていないログを送ると、0バイトなので見事に引っかかる。

[同じ報告](https://github.com/grafana/loki/issues/17371)が上がっていて、[3.5.1では `size >= 0` に修正されていた](https://github.com/grafana/loki/blob/v3.5.1/pkg/loghttp/push/push.go)。こちらは次回Lokiをアップデートしたら再確認しようと思う。

## おわりに

大掃除は年内に。
