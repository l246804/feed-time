# 部署与用户级自启动

本项目使用 Nitro 的 Node 生产产物运行。源码检出目录只负责拉取代码和构建，生产服务
不直接读取源码目录中的 `.output/` 或 `.data/`。每次发布都会生成独立 release，并通过
`current` 软链接切换；旧 release 保留，便于故障排查和回滚。

当前服务器上的目录约定如下：

| 用途               | 路径                                                  |
| ------------------ | ----------------------------------------------------- |
| 源码与构建入口     | `/home/leihaohao/workspace/feed-time`                 |
| 发布目录           | `$HOME/.local/share/feed-time/releases/`              |
| 当前 release       | `$HOME/.local/share/feed-time/current`                |
| 持久化 SQLite 数据 | `$HOME/.local/share/feed-time/.data/feed-time.sqlite` |
| 发布前自动备份     | `$HOME/.local/share/feed-time/backups/<release-id>/`  |
| 用户级服务         | `$HOME/.config/systemd/user/feed-time.service`        |

下面的步骤针对当前服务器用户 `leihaohao` 以及仓库路径
`/home/leihaohao/workspace/feed-time`。仓库内的服务单元见
[`deploy/feed-time.service`](../deploy/feed-time.service)。

## 首次部署

首次部署或以后更新，在仓库根目录执行：

```bash
cd /home/leihaohao/workspace/feed-time
vp install
bash deploy/publish-user-release.sh
```

发布脚本会构建 `.output/`，将其复制到新的时间戳 release，首次运行时把旧的
`/home/leihaohao/workspace/feed-time/.data/` 复制到独立数据目录，然后原子切换
`current` 并重启服务；如果已有数据库，还会在启动新 release 前自动备份到
`backups/<release-id>/`。旧目录、旧 release 和旧备份都不会被脚本删除。

`systemctl --user` 不需要 root 权限。若要让服务在服务器重启后、用户尚未登录时也自动启动，
只需由有权限的管理员执行一次：

```bash
sudo loginctl enable-linger "$USER"
```

若管理员不允许普通用户执行这条命令，请让管理员对 `leihaohao` 执行
`loginctl enable-linger leihaohao`。

## 访问与检查

服务默认监听 `0.0.0.0:43127`，这是本机当前未占用的高位端口，适合在受信任的家庭
局域网直接访问：

```bash
systemctl --user status feed-time.service --no-pager
journalctl --user -u feed-time.service -f
curl http://127.0.0.1:43127/api/health
```

若服务器前面已有 Nginx/Caddy 等反向代理，不要直接修改仓库里的服务单元；请用可选
环境文件覆盖监听地址和端口：

```bash
mkdir -p "$HOME/.config/feed-time"
cat > "$HOME/.config/feed-time/environment" <<'EOF'
HOST=127.0.0.1
PORT=43127
EOF
systemctl --user daemon-reload
systemctl --user restart feed-time.service
```

也可以直接创建可选的 `$HOME/.config/feed-time/environment` 覆盖环境变量，例如：

```text
HOST=127.0.0.1
PORT=43127
```

## 数据备份与版本回滚

SQLite 数据已经脱离源码和 release，但版本迁移仍可能改变数据库结构。发布脚本会在
停止旧服务后自动复制整个 `.data` 目录到
`$HOME/.local/share/feed-time/backups/<release-id>/`。如需额外手工备份，可以执行：

```bash
systemctl --user stop feed-time.service
cp -a "$HOME/.local/share/feed-time/.data" \
  "$HOME/.local/share/feed-time/.data.backup-$(date +%Y%m%d-%H%M%S)"
systemctl --user start feed-time.service
```

如果新 release 启动失败，可以先查看旧 release：

```bash
ls -1dt "$HOME/.local/share/feed-time/releases"/*
journalctl --user -u feed-time.service -n 100 --no-pager
```

回滚代码时应同时考虑数据库迁移；仅切回旧 release 不会自动撤销已经执行的 SQLite
迁移，必要时必须先停止服务并恢复对应的数据备份。

## 更新部署

```bash
cd /home/leihaohao/workspace/feed-time
git pull --ff-only
vp install
bash deploy/publish-user-release.sh
systemctl --user status feed-time.service --no-pager
```

更新前应按上面的备份步骤保留数据库副本。该文件包含家庭、宝宝、记录以及会话数据；
当前版本的数据库启动迁移遵循仓库 ADR 中记录的兼容性和重置策略。

## 停止、禁用与卸载

```bash
systemctl --user disable --now feed-time.service
rm "$HOME/.config/systemd/user/feed-time.service"
systemctl --user daemon-reload
```

若不再需要“未登录也自启动”，再由管理员执行：

```bash
sudo loginctl disable-linger leihaohao
```
