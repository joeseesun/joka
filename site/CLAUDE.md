# site/
> L2 | Parent: ../CLAUDE.md

Joka 静态官网（https://joka.qiaomu.ai/），采用纯色极简布局，部署至 VPS `/www/wwwroot/joka.qiaomu.ai`。

Member list
index.html: 产品首页，含 SEO/GEO 元数据、Umami 统计脚本、多端下载区、交给 Agent 提示词与弹窗交互入口
styles.css: 纯色视觉样式表（冷瓷底 #FAFAFD + 深靛墨 #181426 + 品牌紫 #7C3AED + 思源宋体/黑体，全站无渐变）
app.js: 交互脚本：界面巡游标签切换、截图灯箱、打赏/关注弹窗、剪贴板复制、滚动显现与 Service Worker 注册
llms.txt: 面向 AI Agent 的标准安装与验签说明（支持 Apple Silicon / Intel Mac 与 Windows 说明）
robots.txt: 搜索引擎抓取规则，指向 sitemap.xml
sitemap.xml: 站点地图（首页与 llms.txt）
site.webmanifest: PWA 应用清单，引用 app-icon.png 与 icon-512.png
sw.js: 静态壳缓存 Service Worker（放行 /downloads/ 大文件直连）
assets/: 真实工作室截图、纯色应用图标、social-card.png、打赏码与关注二维码

[PROTOCOL]: Update this header on change, then check CLAUDE.md
