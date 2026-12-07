/**
 * [INPUT]: depends on src/assets/sticker-pack/pack.json.gz (Vite URL asset, lazy-fetched & gzip-decompressed on demand)
 * [OUTPUT]: exports AssetCat, AssetItem, ASSET_CATS, STICKER_QUICK_TAGS, LINE_QUICK_TAGS, lucideZh, loadAssetPack, searchAssetPack, buildAssetSvg, buildAssetThumbUrl
 * [POS]: offline 3,100+ Fluent Emoji (MIT) & Lucide (ISC) icon/sticker library ported from qiaomu-cover-design inside core/
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import packUrl from '../assets/sticker-pack/pack.json.gz?url';

export type AssetCat = 'sticker' | 'line';

export interface AssetItem {
  id: string;
  cat: AssetCat;
  zh: string;
  hay: string;
  body: string;
}

export interface LoadedAssetPack {
  stickers: AssetItem[];
  lines: AssetItem[];
}

interface RawPack {
  emoji: [string, string, string, string, string][];
  line: [string, string][];
}

export const ASSET_CATS: { id: AssetCat; zh: string; license: string }[] = [
  { id: 'sticker', zh: '表情贴纸', license: 'Fluent Emoji · MIT' },
  { id: 'line', zh: '线性图标', license: 'Lucide · ISC' },
];

export const STICKER_QUICK_TAGS = [
  '火', '爱心', '火箭', '灯泡', '皇冠', '奖杯', '礼物', '对勾', '警告', '钱', '书', '大脑', '咖啡', '猫',
];

export const LINE_QUICK_TAGS = [
  '箭头', '对勾', '星星', '爱心', '火', '灯泡', '书', '电脑', '时间', '搜索', '设置', '用户', '位置', '链接',
];

const LUCIDE_RAW = `square 方形 方块;arrow 箭头;off 关闭 禁用;file 文件;circle 圆 圆形;up 上 向上;down 下 向下;plus 加号 添加;check 对勾 勾 完成;right 右;left 左;x 叉 关闭;chart 图表 统计;minus 减号;clock 时钟 时间;horizontal 水平;vertical 垂直;align 对齐;dashed 虚线;user 用户 人;message 消息 聊天 评论;folder 文件夹;book 书 书本 阅读;text 文字 文本;line 线;list 列表 清单;search 搜索 放大镜;calendar 日历 日期;panel 面板;badge 徽章;cloud 云;dot 点;round 圆角;corner 角;git 代码;shield 盾牌 安全;heart 爱心 心 喜欢;cog 齿轮 设置;pen 笔 钢笔;map 地图;big 大;pin 图钉 定位;monitor 显示器 屏幕;open 打开;chevron 尖角;code 代码 编程;move 移动;end 结束;lock 锁 加密;chevrons 双箭头;clipboard 剪贴板;scan 扫描 扫码;mail 邮件 邮箱 信;start 开始;star 星星 星 收藏;bottom 底部;mouse 鼠标;bar 条;image 图片 照片;key 钥匙 密钥;card 卡片;column 列;database 数据库 数据;layout 布局;top 顶部;pointer 指针 光标;receipt 收据 发票;center 居中;alert 警告 提醒;bell 铃铛 通知 提醒;bookmark 书签;play 播放;package 包裹 快递;wifi 无线 网络;rotate 旋转;audio 音频 声音;battery 电池 电量;copy 复制;sun 太阳 晴天;face 脸 表情;grid 网格;hand 手;table 表格 桌子;type 字体;music 音乐 音符;signal 信号;volume 音量;heading 标题;house 房子 家;layers 图层 层;phone 电话 手机;sticky 便签;ticket 门票 票;alarm 闹钟;percent 百分比 折扣;question 问号 问题 疑问;mark 标记;globe 地球 全球 国际;lamp 台灯 灯;save 保存;split 拆分;note 笔记 便签;waves 波浪 海浪;archive 归档 档案;banknote 钞票 现金 钱;warning 警告;briefcase 公文包 工作 职场;car 汽车 车;moon 月亮 夜晚;eye 眼睛 查看;gallery 画廊 相册;share 分享;mic 麦克风 话筒 录音;smartphone 手机 智能手机;notebook 笔记本;pencil 铅笔 编辑;rectangle 矩形;server 服务器;shopping 购物;camera 相机 拍照 摄影;pie 饼图;power 电源 开关;rain 雨 下雨;wind 风;zap 闪电 快速;diamond 钻石 菱形;disc 光盘;link 链接;video 视频;filter 筛选 过滤;flag 旗帜 旗子;kanban 看板;plane 飞机;printer 打印机;radio 收音机 电台;refresh 刷新;scissors 剪刀 剪裁;dollar 美元 钱;bot 机器人 AI;wine 红酒;brain 大脑 思考 智慧;bug 虫子 漏洞;building 建筑 大楼 公司;download 下载;snow 雪;upload 上传;droplet 水滴;sliders 滑块 调节;terminal 终端 命令行;fish 鱼;flask 烧瓶 实验;gamepad 手柄 游戏;keyboard 键盘;laptop 笔记本电脑 电脑;library 图书馆;quote 引用 引号;ruler 尺子 测量;send 发送;ship 轮船 船;cart 购物车;tag 标签 价签;timer 计时器 计时;train 火车;trending 趋势 增长;tv 电视;wallet 钱包;headphones 耳机 音乐;fire 火 火焰;brush 刷子 画笔;cake 蛋糕 生日;coins 硬币 金币 钱;compass 指南针 方向;dna 基因;earth 地球;fishing 钓鱼;flame 火焰 火 热门;flower 花 鲜花;glasses 眼镜;handshake 握手 合作;hourglass 沙漏 时间;lightbulb 灯泡 创意 想法;megaphone 喇叭 扩音器 公告 宣传;mountain 山 山峰;palette 调色板 配色;coffee 咖啡;crown 皇冠 王冠;feather 羽毛;film 胶片 电影;focus 专注 对焦;gem 宝石;gift 礼物 礼品;goal 目标;graduation 毕业;guitar 吉他 乐器;hamburger 汉堡;hammer 锤子;highlighter 荧光笔 标记;leaf 叶子 环保;lighthouse 灯塔;magnet 磁铁 吸引;medal 奖牌 勋章;microscope 显微镜 科研;newspaper 报纸 新闻;orbit 轨道;paperclip 回形针 附件;party 派对 聚会;paw 爪子 宠物;pizza 披萨;plant 植物 盆栽;podcast 播客;presentation 演示 汇报 PPT;puzzle 拼图;rainbow 彩虹;rocket 火箭 发射 增长;sailboat 帆船;school 学校;shield 盾牌 安全;smile 微笑 笑脸;snowflake 雪花 冬天;sprout 发芽 成长;stamp 印章 邮票;sticker 贴纸;store 商店;sunrise 日出;sunset 日落;sword 剑;target 靶子 目标;telescope 望远镜;thumbs 点赞;trophy 奖杯 冠军;umbrella 雨伞 伞;users 用户 团队 多人;utensils 餐具 美食;watch 手表;wrench 扳手 工具`;

const LUCIDE_ZH: Record<string, string> = Object.fromEntries(
  LUCIDE_RAW.split(';').map((pair) => {
    const i = pair.indexOf(' ');
    return [pair.slice(0, i), pair.slice(i + 1)];
  }),
);

export function lucideZh(id: string): string {
  return [
    ...new Set(
      id
        .split('-')
        .map((w) => LUCIDE_ZH[w])
        .filter((w): w is string => Boolean(w)),
    ),
  ].join(' ');
}

const LINE_ZH: Record<string, string> = {
  箭头: 'arrow', 对勾: 'check', 星星: 'star', 爱心: 'heart', 火: 'flame', 灯泡: 'lightbulb',
  皇冠: 'crown', 奖杯: 'trophy', 书: 'book', 电脑: 'laptop', 手机: 'smartphone', 相机: 'camera',
  时间: 'clock', 搜索: 'search', 设置: 'settings', 用户: 'user', 邮件: 'mail', 位置: 'map-pin',
  日历: 'calendar', 文件: 'file', 链接: 'link', 下载: 'download', 上传: 'upload', 播放: 'play',
  音乐: 'music', 图片: 'image', 锁: 'lock', 钱: 'wallet', 购物: 'shopping', 礼物: 'gift',
  云: 'cloud', 太阳: 'sun', 月亮: 'moon', 闪电: 'zap', 盾牌: 'shield', 点赞: 'thumbs-up',
  评论: 'message', 分享: 'share', 书签: 'bookmark', 标签: 'tag', 旗帜: 'flag', 警告: 'alert',
  提示: 'info', 问号: 'help', 加号: 'plus', 关闭: 'x', 圆: 'circle',
};

const PINNED_STICKERS = [
  'fire', 'red-heart', 'rocket', 'light-bulb', 'star', 'crown', 'trophy', 'party-popper',
  'gift', 'check-mark-button', 'cross-mark', 'warning', 'thumbs-up', 'eyes', 'brain',
  'money-bag', 'gem-stone', 'hundred-points', 'collision', 'high-voltage', 'bullseye',
  'megaphone', 'bell', 'books', 'laptop', 'memo', 'magnifying-glass-tilted-left', 'camera',
  'musical-note', 'rainbow', 'sun', 'cloud', 'seedling', 'coffee', 'pizza', 'cat-face',
  'robot', 'alarm-clock', 'locked',
];

const clean = (s: string) => s.toLowerCase().trim();

let packCache: Promise<LoadedAssetPack> | undefined;

export function loadAssetPack(): Promise<LoadedAssetPack> {
  packCache ??= (async () => {
    try {
      const res = await fetch(packUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      const text = await new Response(
        new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).text();
      const pack = JSON.parse(text) as RawPack;
      return {
        stickers: pack.emoji
          .filter(([id]) => id !== 'sparkles')
          .map(([id, zh, zhTags, en, body]): AssetItem => ({
            id,
            cat: 'sticker',
            zh,
            hay: clean(`${zh} ${zhTags} ${en} ${id.replace(/-/g, ' ')}`),
            body,
          })),
        lines: pack.line
          .filter(([id]) => id !== 'sparkles' && id !== 'wand-sparkles')
          .map(([id, body]): AssetItem => ({
            id,
            cat: 'line',
            zh: id.replace(/-/g, ' '),
            hay: clean(`${id.replace(/-/g, ' ')} ${lucideZh(id)}`),
            body,
          })),
      };
    } catch {
      packCache = undefined;
      return { stickers: [], lines: [] };
    }
  })();
  return packCache;
}

export function searchAssetPack(
  all: LoadedAssetPack,
  cat: AssetCat,
  query: string,
): AssetItem[] {
  const pool = cat === 'sticker' ? all.stickers : all.lines;
  let q = clean(query);
  if (!q) {
    if (cat !== 'sticker') return pool.slice(0, 360);
    const rank = new Map(PINNED_STICKERS.map((id, i) => [id, i]));
    const first = PINNED_STICKERS.map((id) => pool.find((p) => p.id === id)).filter(
      (p): p is AssetItem => Boolean(p),
    );
    return [...first, ...pool.filter((p) => !rank.has(p.id))];
  }
  if (cat === 'line' && /[\u3400-\u9fff]/.test(q)) {
    q =
      LINE_ZH[query.trim()] ??
      (pool.some((p) => p.hay.includes(q))
        ? q
        : Object.entries(LINE_ZH).find(([k]) => query.includes(k))?.[1] ?? q);
  }
  const trimmed = query.trim();
  const score = (p: AssetItem): number =>
    p.zh === trimmed || p.id === q
      ? 0
      : p.zh.includes(trimmed)
        ? 1
        : p.id.includes(q.replace(/\s+/g, '-'))
          ? 2
          : p.hay.includes(q)
            ? 3
            : 9;
  return pool
    .map((p) => [p, score(p)] as const)
    .filter(([, s]) => s < 9)
    .sort((a, b) => a[1] - b[1])
    .map(([p]) => p);
}

export function buildAssetSvg(a: AssetItem, color = '#181426'): string {
  return a.cat === 'sticker'
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${a.body}</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${a.body.replace(/currentColor/g, color)}</svg>`;
}

export function buildAssetThumbUrl(a: AssetItem, color = '#181426'): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(buildAssetSvg(a, color))}`;
}
