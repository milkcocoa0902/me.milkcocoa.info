---
title: "自宅k8sをアップグレードした半年後、手元のkubeconfigの証明書が切れた（備忘録）"
description: 'kubectl get nodes が認証エラーになり、sudo を付けると今度は localhost:8080 に接続しにいく。自宅k8sのアップグレード履歴と証明書の期限を照らし合わせて、次回の自分用に確認手順をまとめた。'
date: '2027-01-01T23:40:00.000+09:00'
emoji: "🧹"
type: "tech"
topics:
  - Kubernetes
  - kubeadm
published: true
---
:::message
この記事は[個人ブログに掲載している記事](https://me.milkcocoa.info/articles/update-k8s-certificates)のミラーです。

**初稿執筆日：2027年1月1日**

記事内の情報は執筆時点のものです。

個人ブログの記法に従っているため、Zennでは表示が崩れることがあります。その場合は、上記リンクから個人ブログをご覧ください。
:::

こんにちは、ここあです。

元日早々、自宅のk8sに野暮用があって、手癖で `kubectl get nodes` を叩いたら怒られた。

そういえば去年もこの時期に証明書の期限が切れて騒いでいた気がする。気のせいかもしれないけど。  
で、ひと通り証明書を更新してみたものの、相変わらず怒られる。なんで？

先に書いておくと、今回期限が切れていたのは **自分が使っている `~/.kube/config` に埋め込まれたクライアント証明書** だった。  
うちでは `/etc/kubernetes/admin.conf` をここにコピーして使っている。たしか、k8sをセットアップしたときに、ユーザ権限での作業のために促された手順だった気がする。

たぶん来年の自分も忘れているので、備忘録。

## APIサーバーが正常応答しない

最初に出たエラーがこちら。何度も同じことを言われるので、末尾だけ抜粋。

```text
$ kubectl get nodes
error: You must be logged in to the server (the server has asked for the client to provide credentials)
```

最近 `zsh` から `fish` に乗り換えたので、何か設定を移し忘れたかと思って `zsh` に戻してみた。変わらず。  
`kubectl config current-context` もいつも通り `kubernetes-admin@kubernetes`。念のため見た `kubelet` も動いている。

じゃあ `sudo` を付けたらどうだろう。

```text
$ sudo kubectl get nodes
The connection to the server localhost:8080 was refused - did you specify the right host or port?
```

どこに繋ぎにいってるんだろう。。。？

最初のエラーではAPIサーバから認証情報を求められていた。今度は `localhost:8080` への接続そのものを拒否されている。

:::message
`sudo` を付けても `kubectl` が自動で `/etc/kubernetes/admin.conf` を読んでくれるわけではない。  
[`kubectl` が使う設定ファイル](https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/#merging-kubeconfig-files)は次の順で決まる。

1. `--kubeconfig` で指定したファイル
2. 環境変数 `KUBECONFIG` で指定したファイル
3. 実行ユーザの `$HOME/.kube/config`
:::

`sudo` を付けると、`HOME` や引き継がれる環境変数が変わることがある。あとからこの環境で空の設定を指定して試したところ、確かに `kubectl` は `localhost:8080` に繋ぎにいった。どうやら `sudo` 側では自宅k8sの接続先を拾えていなかったらしい。

コピー元の設定で疎通を確認したいなら、コントロールプレーンのノードでこうすればよかった。

```bash
sudo kubectl --kubeconfig=/etc/kubernetes/admin.conf get nodes
```

## 証明書は確かに切れていた

作業日は **2027年1月1日**。まずは普段の `kubectl` が使う証明書の有効期限を見てみる。

```bash
kubectl config view --minify --raw \
  -o jsonpath='{.users[0].user.client-certificate-data}' \
  | base64 -d \
  | openssl x509 -noout -enddate
```

```text
notAfter=Dec 23 14:46:27 2026 GMT
```

切れてた。じゃあコピー元は？

```bash
sudo kubectl --kubeconfig=/etc/kubernetes/admin.conf config view --minify --raw \
  -o jsonpath='{.users[0].user.client-certificate-data}' \
  | base64 -d \
  | openssl x509 -noout -enddate
```

```text
notAfter=Jun  7 04:48:41 2027 GMT
```

まだ半年くらい使えそう。

ついでに `/etc/kubernetes/pki` 配下の `.crt` も確認した。更新前の結果をまとめるとこう。

| 確認したもの | 有効期限（GMT） |
| --- | --- |
| `~/.kube/config` のクライアント証明書 | **2026年12月23日 14:46:27** |
| `/etc/kubernetes/admin.conf` のクライアント証明書 | 2027年6月7日 04:48:41 |
| `apiserver.crt` や `etcd/server.crt` など | 2027年6月7日 04:41:38 |
| 各CA証明書 | 2034年12月20日 14:15:54 |

こうして並べてみると一目瞭然。  
ちなみに、脳がバグっていたので、これらの証明書はすべて切れているものと思い込んでいた。（執筆中にcodexに指摘されて気がついた）

しかも、ここまでで `admin.conf` を指定して実行したのは `config view`。ローカルのファイルを読んだだけで、これを使ってAPIに繋がるかは試していなかった。

## 証明書の更新

そんなわけで、ここからは実際にやった遠回りの記録。先にcodexに聞いていたら、この回り道にたどり着いていなかった。結果オーライかも。

```text
$ sudo kubeadm certs renew all
...
certificate embedded in the kubeconfig file for the admin to use and for kubeadm itself renewed
...
Done renewing certificates. You must restart the kube-apiserver, kube-controller-manager, kube-scheduler and etcd, so that they can use the new certificates.
```

`admin.conf` の証明書の有効期限は `Jan  1 01:05:27 2028 GMT` まで延びた。  
`kubelet` も再起動して、もう一度。

```text
$ kubectl get nodes
error: You must be logged in to the server (the server has asked for the client to provide credentials)
```

まだ繋がらないみたい。  

このあと `admin.conf` を退避して `sudo kubeadm init phase kubeconfig admin` で作り直してみたけど、結果は同じ。そもそも `renew all` のログに、管理者用の証明書も更新したと書いてある。作り直す必要はなかった。

ここでようやく、クラスタを作ったときに `admin.conf` をユーザ領域にコピーしたことを思い出した。  
`~/.kube/config` にコピーし直して、所有者を自分に戻す。手順は最後にまとめておく。

```text
$ kubectl get nodes
NAME                    STATUS   ROLES           AGE    VERSION
server-milkcocoa-info   Ready    <none>          2y9d   v1.36.1
ubuntu-milkcocoa-info   Ready    control-plane   2y9d   v1.36.5
```

治った。

コピー元は最初から有効期限内だったので、今回は最初にこれをコピーし直すだけで済んだ可能性が高い。

なお、実際に `renew all` を実行した場合は、新しい証明書を読み込ませるために[コントロールプレーンの各Podを再起動する必要がある](https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-certs/#manual-certificate-renewal)らしい。`kubelet` の再起動と `kubectl get nodes` の成功だけでは、各Podが新しい証明書を使っているかまでは分からない。まあそのうち物理的に再起動するだろうし、問題ないでしょう。

## そもそも、なぜコピー元だけ6月なのか

去年の今頃、証明書の期限が切れて騒いだ記憶はうっすらある。じゃあ6月7日って何をしてたっけ。

kubeadmが発行する[CA以外の証明書の有効期間はデフォルトで365日](https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-certs/#choosing-certificate-validity-period)。`admin.conf` の期限から365日引いて日本時間に直すと、**2026年6月7日 13時48分41秒**。

......[自宅k8sをアップグレードしたときの備忘録](https://zenn.dev/milkcocoa0902/articles/k8s-upgrade)を書いた日だった。備忘録を書いたことを忘れていた。作業記録をcodexにぶん投げてまとめたもらっただけなので、記憶から抜けていて当然かもしれない。

うちでは `kubeadm`、`kubelet`、`kubectl` をaptで入れている。さすがに半年前のログは残っていないかと思ったら、圧縮されて残っていた。

```bash
zgrep -hE ' upgrade (kubeadm|kubelet|kubectl):' /var/log/dpkg.log* | sort
```

6月6日の夜から、半日くらいかけて `1.30` → `1.31` → … → `1.36` と順番に上げていた。最後のところだけ抜粋。

```text
2026-06-07 13:40:51 upgrade kubeadm:amd64 1.35.5-1.1 1.36.1-1.1
2026-06-07 13:46:22 upgrade kubectl:amd64 1.35.5-1.1 1.36.1-1.1
2026-06-07 13:46:22 upgrade kubelet:amd64 1.35.5-1.1 1.36.1-1.1
```

ここで分かるのはパッケージを更新した時刻まで。クラスタ側にも何か残っていないか調べてみると、[`kubeadm upgrade` がバックアップを作る場所](https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-upgrade/#recovering-from-a-failure-state)があるらしい。

```bash
sudo ls -la /etc/kubernetes/tmp/
```

```text
kubeadm-backup-etcd-2026-06-07-13-42-01
kubeadm-backup-manifests-2026-06-07-13-42-01
kubeadm-backup-etcd-2026-06-07-13-48-41
kubeadm-backup-manifests-2026-06-07-13-48-41
```

最後のバックアップ、さっき逆算した時刻と秒まで一致している。

さらに、クラスタの設定を保存しているConfigMapも見てみる。

```bash
kubectl -n kube-system get configmap kubeadm-config --show-managed-fields \
  -o 'jsonpath={range .metadata.managedFields[*]}{.manager}{" "}{.operation}{" "}{.time}{"\n"}{end}'
```

```text
kubeadm Update 2026-06-07T04:45:03Z
```

こちらも日本時間で同じ日の13時45分03秒に `kubeadm` が更新していた。

[`kubeadm upgrade` はデフォルトで証明書も更新する](https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-certs/#automatic-certificate-renewal) らしい。どうやら6月にアップグレードしたときにコピー元が更新されて、手元には古い証明書が残ったらしい。知らなかった......。

厄介なのは、**コピーを忘れても、その日は普通に `kubectl` が使える**こと。手元の証明書も12月23日までは有効だった。そりゃあ元日に6月の作業なんて思い出せない。  

でもそうすると、定期的に `kubeadm` を更新していたら、コピーさえ忘れなければ証明書は切れないということ......？

:::message
aptで `kubeadm` パッケージを更新しただけでは、証明書は更新されない。  
`kubeadm upgrade` でコントロールプレーンをアップグレードすると、デフォルトで `admin.conf` の証明書も更新される。**期限が来る前にアップグレードして、毎回手元にもコピーすること。**
:::

## 次回の自分へ

また同じエラーが出たら、証明書を更新する前にまずこの2つを試す。

```bash
kubectl get nodes
sudo kubectl --kubeconfig=/etc/kubernetes/admin.conf get nodes
```

後者だけ成功するなら、まずは普段使っているkubeconfigの接続先と証明書の期限を確認する。コピー元も含めてkubeadm管理下の証明書をまとめて確認するには、これが便利。

```bash
sudo kubeadm certs check-expiration
```

ここに出てくる `admin.conf` はコピー元。**手元の `~/.kube/config` の期限は別途確認すること。**

最後に、アップグレードや手動更新で `admin.conf` の証明書が新しくなったら、[ユーザ領域にもコピーする](https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-certs/#copying-the-administrator-certificate-optional)。

:::message alert
以下は、うちのように管理者本人が `admin.conf` のコピーだけを使っている場合の手順。  
**`~/.kube/config` を丸ごと上書きすると、ほかのクラスタの設定も消えてしまう**ので注意。
:::

```bash
sudo cp -i /etc/kubernetes/admin.conf "$HOME/.kube/config"
sudo chown "$(id -u):$(id -g)" "$HOME/.kube/config"
chmod 600 "$HOME/.kube/config"
```

そして、古い証明書がまだ使えるうちは `kubectl get nodes` が成功してもコピーしたかどうかは分からない。次からはファイルの中身も比べておく。

```bash
sudo cmp /etc/kubernetes/admin.conf "$HOME/.kube/config" && echo "コピー元と一致"
kubectl get nodes
```

## さいごに
元旦から障害対応。
