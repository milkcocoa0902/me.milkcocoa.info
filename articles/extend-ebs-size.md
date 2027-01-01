---
title: "EBSの容量が不足したので拡張してみた（備忘録）"
description: 'EBSの容量が不足してしまってパッケージの更新も満足にできなくなってしまったので、拡張しました。'
date: '2027-01-01T11:15:00.000+09:00'
emoji: "🗃️"
type: "tech"
topics:
  - AWS
  - EBS
published: true
---
:::message
この記事は[個人ブログに掲載している記事](https://me.milkcocoa.info/articles/extend-ebs-size)のミラーです。

**初稿執筆日：2027年1月1日**

記事内の情報は執筆時点のものです。

個人ブログの記法に従っているため、Zennでは表示が崩れることがあります。その場合は、上記リンクから個人ブログをご覧ください。
:::

## はじめに

EC2上で運用しているメールサーバのOSバージョンを更新しようとした。  
更新前の状態は、以下の通り `Amazon Linux 2023の2023.12.20261102` を使用。

```
cat /etc/os-release
NAME="Amazon Linux"
VERSION="2023"
ID="amzn"
ID_LIKE="fedora"
VERSION_ID="2023"
PLATFORM_ID="platform:al2023"
PRETTY_NAME="Amazon Linux 2023.12.20261102"
ANSI_COLOR="0;33"
CPE_NAME="cpe:2.3:o:amazon:amazon_linux:2023"
HOME_URL="https://aws.amazon.com/linux/amazon-linux-2023/"
DOCUMENTATION_URL="https://docs.aws.amazon.com/linux/"
SUPPORT_URL="https://aws.amazon.com/premiumsupport/"
BUG_REPORT_URL="https://github.com/amazonlinux/amazon-linux-2023"
VENDOR_NAME="AWS"
VENDOR_URL="https://aws.amazon.com/"
SUPPORT_END="2029-06-30"
```

年が明けて、ふと確認したら、 `2023.12.20261219` が降ってきていたので、更新しようとした
```
sudo dnf update --releasever 2023.12.20261219
```

、、、、、、が、ストレージの空きがなくて失敗した。。。

```
Error Summary
-------------
Disk Requirements:
   At least 1121MB more space needed on the / filesystem.
```

ちなみに余談だが、いままでは2~3週間に1回パッチが出ていたくらいの記憶だが、昨今の情勢的に、かなりハイペースでリリースされていそう。
```
A newer release of "Amazon Linux" is available.
  Version 2023.12.20261109:
  Version 2023.12.20261112:
  Version 2023.12.20261117:
  Version 2023.12.20261118:
  Version 2023.12.20261119:
  Version 2023.12.20261120:
  Version 2023.12.20261127:
  Version 2023.12.20261204:
  Version 2023.12.20261209:
  Version 2023.12.20261210:
  Version 2023.12.20261211:
  Version 2023.12.20261215:
  Version 2023.12.20261217:
  Version 2023.12.20261218:
  Version 2023.12.20261219:
Run "/usr/bin/dnf check-release-update" for full release and version update info
```

## 空き容量の確保

話を戻す。  
空き容量を確認してみると、確かにすべて埋まってしまっている。
```
df -h
Filesystem        Size  Used Avail Use% Mounted on
devtmpfs          4.0M     0  4.0M   0% /dev
tmpfs             958M     0  958M   0% /dev/shm
tmpfs             384M  764K  383M   1% /run
efivarfs          128K  3.2K  120K   3% /sys/firmware/efi/efivars
/dev/nvme0n1p1    8.0G  7.9G   62M 100% /
tmpfs             958M   16K  958M   1% /tmp
/dev/nvme0n1p128   10M  1.3M  8.7M  13% /boot/efi
tmpfs             192M     0  192M   0% /run/user/1000
```

仕方がないのでjournalログを掃除した。ログの中身を見ずに脳死で実行したので、消えてはいけないログがあったかもしれない。
```
sudo journalctl --vacuum-size 4M
Vacuuming done, freed 0B of archived journals from /run/log/journal.
Deleted archived journal /var/log/journal/ec28112df8db0cfc0046e1b03f0fe730/user-1001@ee4f0d44ff9e45bda37229d57be7e503-00000000022e7fae-000661c38f41f645.journal (2.8M).
Deleted archived journal /var/log/journal/ec28112df8db0cfc0046e1b03f0fe730/system@9331414e57f54c0ca1ce6d5dfdbb220e-00000000022f56e0-000661f66e8e670e.journal (44.7M).
......
......
Deleted archived journal /var/log/journal/ec28112df8db0cfc0046e1b03f0fe730/system@9331414e57f54c0ca1ce6d5dfdbb220e-00000000023618ca-000663998ae7790c.journal (40.0M).
Deleted archived journal /var/log/journal/ec28112df8db0cfc0046e1b03f0fe730/user-1001@ee4f0d44ff9e45bda37229d57be7e503-0000000002364c17-000663a65c34a6a0.journal (2.8M).
Vacuuming done, freed 336.0M of archived journals from /var/log/journal/ec28112df8db0cfc0046e1b03f0fe730.
Vacuuming done, freed 0B of archived journals from /var/log/journal.
```

dnfキャッシュもクリアした。でも結局やりたいのはdnfによるパッケージ更新なので、無価値な気がする。
```
sudo dnf clean all
Warning: failed loading '/etc/yum.repos.d/rspamd.repo', skipping.
415 files removed
```


## EBSの拡張
ということで、EBSのサイズを拡張して、根本解決を図る。

まずはコンソールで増やしてみる。
![ダイアログ](/images/extend-ebs-size/ebs-change-dialog.png)


どうやらストレージが拡張されたことは認識したらしい。けどパーティションはまだ8GB。
```
lsblk
NAME          MAJ:MIN RM SIZE RO TYPE MOUNTPOINTS
nvme0n1       259:0    0  20G  0 disk
├─nvme0n1p1   259:1    0   8G  0 part /
├─nvme0n1p127 259:2    0   1M  0 part
└─nvme0n1p128 259:3    0  10M  0 part /boot/efi
```

### パーティションの拡張

パーティションを拡張する。
```
# `/dev/デバイス <パーティション番号>`
sudo growpart /dev/nvme0n1 1
CHANGED: partition=1 start=24576 old: size=16752607 end=16777183 new: size=41918431 end=41943007
```

無事に拡張された。
```
lsblk
NAME          MAJ:MIN RM SIZE RO TYPE MOUNTPOINTS
nvme0n1       259:0    0  20G  0 disk
├─nvme0n1p1   259:1    0  20G  0 part /
├─nvme0n1p127 259:2    0   1M  0 part
└─nvme0n1p128 259:3    0  10M  0 part /boot/efi
```

### ファイルシステムの拡張
でもまだ使用できるのは8GBっぽい。ファイルシステムも拡張しないといけない様子。

```
df -hT
Filesystem       Type      Size  Used Avail Use% Mounted on
devtmpfs         devtmpfs  4.0M     0  4.0M   0% /dev
tmpfs            tmpfs     958M     0  958M   0% /dev/shm
tmpfs            tmpfs     384M  764K  383M   1% /run
efivarfs         efivarfs  128K  3.2K  120K   3% /sys/firmware/efi/efivars
/dev/nvme0n1p1   xfs       8.0G  6.6G  1.4G  83% /
tmpfs            tmpfs     958M   16K  958M   1% /tmp
/dev/nvme0n1p128 vfat       10M  1.3M  8.7M  13% /boot/efi
tmpfs            tmpfs     192M     0  192M   0% /run/user/1000
```

xfsであることがわかったので、 `xfs_growfs` を使用して拡張する。
```
sudo xfs_growfs -d /
meta-data=/dev/nvme0n1p1         isize=512    agcount=2, agsize=1047040 blks
         =                       sectsz=4096  attr=2, projid32bit=1
         =                       crc=1        finobt=1, sparse=1, rmapbt=0
         =                       reflink=1    bigtime=1 inobtcount=1 nrext64=0
         =                       exchange=0
data     =                       bsize=4096   blocks=2094075, imaxpct=25
         =                       sunit=128    swidth=128 blks
naming   =version 2              bsize=16384  ascii-ci=0, ftype=1, parent=0
log      =internal log           bsize=4096   blocks=16384, version=2
         =                       sectsz=4096  sunit=4 blks, lazy-count=1
realtime =none                   extsz=4096   blocks=0, rtextents=0
data blocks changed from 2094075 to 5239803
```

無事にファイルシステムも拡張された。
```
df -hT
Filesystem       Type      Size  Used Avail Use% Mounted on
devtmpfs         devtmpfs  4.0M     0  4.0M   0% /dev
tmpfs            tmpfs     958M     0  958M   0% /dev/shm
tmpfs            tmpfs     384M  764K  383M   1% /run
efivarfs         efivarfs  128K  3.2K  120K   3% /sys/firmware/efi/efivars
/dev/nvme0n1p1   xfs        20G  6.7G   14G  34% /
tmpfs            tmpfs     958M   16K  958M   1% /tmp
/dev/nvme0n1p128 vfat       10M  1.3M  8.7M  13% /boot/efi
tmpfs            tmpfs     192M     0  192M   0% /run/user/1000
```

## さいごに
更新も無事完了。ちなみにバックアップ取らずに作業開始した。危ない。

```
cat /etc/os-release
NAME="Amazon Linux"
VERSION="2023"
ID="amzn"
ID_LIKE="fedora"
VERSION_ID="2023"
PLATFORM_ID="platform:al2023"
PRETTY_NAME="Amazon Linux 2023.12.20261219"
ANSI_COLOR="0;33"
CPE_NAME="cpe:2.3:o:amazon:amazon_linux:2023"
HOME_URL="https://aws.amazon.com/linux/amazon-linux-2023/"
DOCUMENTATION_URL="https://docs.aws.amazon.com/linux/"
SUPPORT_URL="https://aws.amazon.com/premiumsupport/"
BUG_REPORT_URL="https://github.com/amazonlinux/amazon-linux-2023"
VENDOR_NAME="AWS"
VENDOR_URL="https://aws.amazon.com/"
SUPPORT_END="2029-06-30"
```
