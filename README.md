# AgentHub Web

AgentHub Web 是 AgentHub 的本地前端工作台，提供会话列表、聊天输入、Agent 配置、权限审批、附件上传和产物预览等界面能力。它通过 WebSocket 连接 `agenthub-acpx-proxy`，不直接访问本地文件系统。

## 快速启动

```powershell
npm install
npm.cmd run dev -- --host 127.0.0.1
```

默认访问地址：

```text
http://127.0.0.1:5173
```

前端默认连接：

```text
ws://127.0.0.1:8765
```

## 常用命令

```powershell
npm.cmd run dev
npm.cmd run build
```

## 文档

详细说明统一放在 `docs/`：

- [架构设计](./docs/架构设计.md)
- [功能说明](./docs/功能说明.md)
- [接口协议](./docs/接口协议.md)
- [设计规范](./docs/设计规范.md)
- [配置与部署](./docs/配置与部署.md)

## 相关仓库

后端本地代理见 `../agenthub-acpx-proxy`。
