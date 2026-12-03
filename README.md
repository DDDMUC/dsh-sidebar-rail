# dsh-sidebar-rail · 图标窄栏

给 DSH 的侧栏做减法：**面板图标收进一条 40px 的竖栏，工作区与会话列表占右边的整列。**

简体中文 | [English](README.en.md)

## 它做什么

侧栏内部改成两列：

- **左列 40px**：所有面板入口（插件 / 自动化任务 / 记忆管理 / 免费搜索 / 左栏管理 …）
  变成 36×36 的图标方块，一个一行，自己滚动；当前面板左侧有一条强调条；
- **右列**：品牌、新建会话、工作区、会话列表、底部账号栏，**宽度一点没少**，
  标题能拿回被图标挤掉的横向空间；
- 图标悬停显示面板名（用系统原生提示，不是自绘气泡）。
- 窄栏顶上有一个「小房子」新会话按钮，和官方那个「新会话」是同一个动作。
- 鼠标移到小房子上，工作区列表从窄栏右侧展开（220ms 宽限，可以挪进去点）。

关掉开关就恢复官方原样，不留痕迹。

## 为什么不是「整条侧栏变窄」

那样做过，失败了。侧栏那一列是 DSH 外壳网格的第一轨，宽度写在 AppFrame 的
**内联样式** `gridTemplateColumns` 上，外部样式表压不住它（React 每次渲染都会重写）。
压不住时侧栏仍留在 280px，而隐藏标题、画首字的规则却生效了，于是会话全变成首字 ——
半坏状态，比不做更糟。

现在的做法是**不动外层列**，只重排侧栏**内部**那一个滚动框（`scrollArea`）：
把它变成 `40px | 1fr` 的两列栅格，面板列表进第一列，其余进第二列。外层列宽 280px 不变。

## 官方类名怎么拿到（关键）

侧栏的类名全是 CSS Module 的 `<hash>_<local>`，哈希每次构建都会变。**这里一个都不写死**，
而是从 DSH 给自己注入的那份样式表里读：

    ```
    <style data-plugin-css="@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css">
    ```

    function resolveNames(sheet, required, optional) {
      const tag = document.querySelector('style[data-plugin-css="' + sheet + '"]')
      const text = tag.textContent || ''
      for (const key of required) {
        const match = text.match(new RegExp('\\.([A-Za-z0-9_-]+_' + key + ')(?![A-Za-z0-9_-])'))
        if (match === null) return null      // 缺一个就什么都不画
        names[key] = match[1]
      }
    }

取不到（tag 还没注入 / 某个键名变了）就**什么都不画** —— 宁可没有，也不给半个皮肤。

## 装

    dsh plugin --profile web add dsh-sidebar-rail

装完重启 DSH。

## 配置

| 开关 | 默认 | 说明 |
|---|---|---|
| 图标窄栏 | 开 | 关掉即官方原样 |
| 图标提示 | 开 | 悬停显示面板名（系统原生提示） |

窄栏的开关在插件页里（装了聚合包时是「左栏管理」那一页）。

## 已知边界

- 只在**展开状态**下有意义；DSH 收起时的 56px 轨道是官方行为，本插件不接管；
- 侧栏若有第三方插件往面板列表里塞了非图标内容，那一行会跟着变成 36px 高。

## 开发

    npm test

测试锁的是最容易被打断的四件事：**源码里不许出现官方类名哈希**、**栅格必须挂在 scrollArea 上**、
**缺一个类名就什么都不画**、**卸载只删自己加的东西**。

## 许可证

MIT
