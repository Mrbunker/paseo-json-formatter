# JSON 格式化 - 逐层解析嵌套的 JSON 字符串

- 通过工作区 tab 菜单打开面板
- 复制节点路径、值与独立 JSON
- 创建 Agent 会话并将 JSON 快照加入输入框
- 暗色主题色适配，手机端适配

[线上体验链接](https://mrbunker.github.io/paseo-json-formatter/?demo=true)

## 界面截图

节点路径、值与独立 JSON 复制：

[![JSON 树形视图与节点菜单](assets/screenshot-tree.png)](assets/screenshot-tree.png)

数组表格视图：

[![JSON 数组表格视图](assets/screenshot-table.png)](assets/screenshot-table.png)

## 数据访问与限制

普通格式化和搜索在客户端内存中执行。新建 Paseo tab 或点击粘贴按钮时读取剪贴板；复制操作只将选定内容写入剪贴板。格式化器不会自动上传 JSON，也不持久化输入；关闭面板会丢弃当前输入。

Ask Agent 读取当前工作区和最近会话的 Agent 配置，并创建会话。JSON 引用是由 Paseo 输入框管理的独立快照；发送包含该引用的消息时，JSON 会作为问题上下文提交给选定的 Agent 提供方。会话存储及提供方的数据处理遵循你的 Paseo 和提供方配置。随后修改格式化器输入不会改变已有引用。点击 HTTP(S) 值会通过客户端链接接口访问对应网站。
