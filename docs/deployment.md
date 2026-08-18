# WSL 部署与局域网访问

目标形态：Windows + WSL 常开一台平板/主机当服务器，家人手机在同一局域网内
打开网页直接使用。**无账号体系，安全由局域网边界承担**（见
[ADR 0001](../docs/adr/0001-no-accounts-lan-only.md)），不要暴露到公网。

## 1. 环境要求

- Windows + WSL2（推荐 Ubuntu 22.04+）
- Node.js **`^20.19.0 || >=22.12.0`**（Nitro v3 的硬性要求）。检查：

  ```bash
  node --version
  ```

  版本不满足时用 nvm 安装：`nvm install 22`。

- pnpm（项目用 `devEngines` 锁定 `11.22.0`，Vite+ 会自动下载）

## 2. 构建

在仓库根目录执行：

```bash
vp install   # 首次或拉取更新后
vp build     # 产出 .output/（前端 + 后端一体）
```

## 3. 启动

```bash
node .output/server/index.mjs
```

默认监听 `0.0.0.0:3000`（局域网所有网卡）。可用环境变量调整：

```bash
PORT=8080 node .output/server/index.mjs
HOST=192.168.9.100 node .output/server/index.mjs   # 只绑定指定网卡
```

生产模式不依赖 `vp dev`，关掉终端会话后进程会退出；长期常开可用
`nohup` / systemd / Windows 计划任务等方式守护。

## 4. 局域网访问验证

在 WSL 内查看主机局域网 IP：

```bash
hostname -I
# 例：192.168.9.100
```

确认服务已监听：

```bash
ss -tlnp | grep 3000
# LISTEN 0 4096 *:3000 ...
```

然后在同一 Wi-Fi 的手机浏览器打开：

```
http://192.168.9.100:3000
```

手机上建议「添加到主屏幕」以全屏方式使用（PWA manifest，无 Service Worker、
无离线缓存；断网时界面会提示失败，符合第一版设计）。

## 5. 常见问题

- **手机打不开**：确认手机与 WSL 主机在同一网段；Windows 防火墙需放行
  Node.js 的 3000 端口（WSL2 与 Windows 共享网络，通常放行一次即可）。
- **首次安装后启动报 Node 版本错误**：按第 1 节升级 Node。
- **数据库**：运行时数据在 `.data/db.sqlite`（已 gitignore）。备份/迁移只需
  复制该文件；没有账号体系，家庭共享边界即局域网。
- **内网穿透**：出门在外查看属于后续版本，需引入 Tailscale 等并重新审视
  安全模型（ADR 0001 已记录该取舍）。
