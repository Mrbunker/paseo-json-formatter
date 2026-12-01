# JSON 格式化 - 逐层解析嵌套的 JSON 字符串

- 通过工作区 tab 菜单或 Command Center 的 Actions 打开 JSON 面板
- 右键 JSON 节点，复制路径或值
- 创建 Agent 会话，将 JSON 快照作为引用加入输入框
- 使用自然语言让 Agent 编辑 JSON，支持撤回修改
- 适配亮暗主题与手机端布局

[线上体验链接](https://mrbunker.github.io/paseo-json-formatter/?demo=true)

## 界面截图

浅色主题：AI 编辑、搜索，以及节点路径、值与独立 JSON 复制。

[![Paseo 浅色主题：JSON 树形视图与节点菜单](assets/screenshot-tree.png)](assets/screenshot-tree.png)

深色主题：数组表格视图与工作区 tab 菜单。

[![Paseo 深色主题：JSON 数组表格视图](assets/screenshot-table.png)](assets/screenshot-table.png)

## 数据访问与限制

普通格式化和搜索在客户端内存中执行。新建 Paseo tab 或点击粘贴按钮时读取剪贴板；复制操作只将选定内容写入剪贴板。格式化器不会自动上传 JSON，也不持久化输入；关闭面板会丢弃当前输入。

左侧顶栏的 AI 编辑可输入修改要求，使用 Paseo 的 Metadata generation 模型配置。点击执行后，JSON 和要求会提交给独立后台 Agent 会话，完成或取消后归档。有效结果才写回；等待期间手动修改原文则不覆盖。完成后 AI 操作卡片保留，并显示撤回按钮，支持一键恢复原始输入及 `⌘Z / Ctrl+Z` 撤回、`⌘Shift+Z / Ctrl+Shift+Z` 重做；网页端仅提示支持 Paseo 环境。

Ask Agent 读取当前工作区和最近会话的 Agent 配置，并创建会话。JSON 引用是由 Paseo 输入框管理的独立快照；发送包含该引用的消息时，JSON 会作为问题上下文提交给选定的 Agent 提供方。会话存储及提供方的数据处理遵循你的 Paseo 和提供方配置。随后修改格式化器输入不会改变已有引用。点击 HTTP(S) 值会通过客户端链接接口访问对应网站。
