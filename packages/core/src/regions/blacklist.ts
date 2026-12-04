/**
 * 版权与商标安全黑名单 + 统一简称（shortName）生成工具
 * 防止程序化构词偶然撞名真实知名俱乐部或现役知名球星
 */

const BLOCKED_CLUBS_EN = new Set([
  'real madrid', 'fc barcelona', 'barcelona', 'atletico madrid', 'sevilla fc', 'valencia cf', 'villarreal cf',
  'manchester united', 'manchester city', 'liverpool fc', 'chelsea fc', 'arsenal fc', 'tottenham hotspur',
  'newcastle united', 'aston villa', 'everton fc', 'west ham united', 'leicester city', 'brighton',
  'bayern munich', 'fc bayern', 'borussia dortmund', 'rb leipzig', 'bayer leverkusen', 'schalke 04',
  'eintracht frankfurt', 'vfb stuttgart', 'werder bremen', 'hamburger sv',
  'juventus', 'ac milan', 'inter milan', 'as roma', 'ssc napoli', 'ss lazio', 'fiorentina', 'atalanta',
  'paris saint-germain', 'olympique marseille', 'olympique lyon', 'as monaco', 'lille osc',
  'ajax amsterdam', 'psv eindhoven', 'feyenoord', 'fc porto', 'sl benfica', 'sporting cp',
  'flamengo', 'palmeiras', 'corinthians', 'sao paulo fc', 'santos fc', 'gremio', 'botafogo', 'fluminense',
  'boca juniors', 'river plate', 'celtic fc', 'rangers fc', 'galatasaray', 'fenerbahce', 'besiktas',
  'al-hilal', 'al-nassr', 'al-ittihad', 'al-ahli',
  'yokohama f. marinos', 'kashima antlers', 'urawa red diamonds', 'kawasaki frontale', 'vissel kobe',
  'shanghai port', 'shanghai shenhua', 'beijing guoan', 'shandong taishan', 'guangzhou fc',
]);

const BLOCKED_CLUBS_ZH = new Set([
  '皇家马德里', '巴塞罗那', '马德里竞技', '曼彻斯特联', '曼彻斯特城', '利物浦', '切尔西', '阿森纳', '热刺',
  '拜仁慕尼黑', '多特蒙德', '勒沃库森', '尤文图斯', '国际米兰', 'AC米兰', '巴黎圣日耳曼',
  '阿贾克斯', '波尔图', '本菲卡', '弗拉门戈', '帕尔梅拉斯', '博卡青年', '河床',
  '上海海港', '上海申花', '北京国安', '山东泰山', '广州恒大',
]);

const BLOCKED_PLAYERS_EN = new Set([
  'lionel messi', 'cristiano ronaldo', 'kylian mbappe', 'erling haaland', 'jude bellingham',
  'vinicius junior', 'lamine yamal', 'harry kane', 'mohamed salah', 'kevin de bruyne',
  'luka modric', 'robert lewandowski', 'neymar junior', 'pedri gonzalez', 'bukayo saka',
  'phil foden', 'cole palmer', 'florian wirtz', 'jamal musiala', 'son heung-min',
  'kaoru mitoma', 'takefusa kubo', 'wu lei', 'diego maradona', 'edson arantes',
]);

const BLOCKED_PLAYERS_ZH = new Set([
  '梅西', '克里斯蒂亚诺·罗纳尔多', '姆巴佩', '哈兰德', '贝林厄姆', '维尼修斯', '亚马尔',
  '哈里·凯恩', '萨拉赫', '德布劳内', '莫德里奇', '莱万多夫斯基', '内马尔', '孙兴慜', '武磊',
]);

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isBlacklistedClubName(zh: string, en: string): boolean {
  const nEn = norm(en);
  const nZh = zh.trim();
  if (BLOCKED_CLUBS_EN.has(nEn) || BLOCKED_CLUBS_ZH.has(nZh)) return true;
  return false;
}

export function isBlacklistedPlayerName(zh: string, en: string): boolean {
  const nEn = norm(en);
  const nZh = zh.trim();
  if (BLOCKED_PLAYERS_EN.has(nEn) || BLOCKED_PLAYERS_ZH.has(nZh)) return true;
  return false;
}

/**
 * 为英文俱乐部名生成转播级 3 字母代码（如 Oakbridge Rovers -> OAK）
 * 自动跳过 FC/SV/CF/Real/Deportivo 等常见前缀词，尽量取主地名词
 */
const SKIP_PREFIX_WORDS = new Set([
  'fc', 'sc', 'sv', 'cf', 'cd', 'ud', 'ec', 'cr', 'ac', 'as', 'ca', 'rc', 'fk', 'nk', 'sk',
  'vfb', 'vfl', 'tsv', 'spvgg', '1.', 'real', 'deportivo', 'atletico', 'atlético', 'sporting',
  'racing', 'gremio', 'grêmio', 'eintracht', 'borussia', 'olympique', 'inter', 'club', 'al', 'el',
]);

export function makeEnglishShortCode(placeEn: string, fullEn: string, usedCodes?: Set<string>): string {
  const words = (placeEn || fullEn)
    .replace(/[^A-Za-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .map(w => w.trim())
    .filter(Boolean);

  const meaningful = words.filter(w => !SKIP_PREFIX_WORDS.has(w.toLowerCase()));
  const primary = (meaningful[0] || words[0] || 'CLB').toUpperCase();
  const secondary = (meaningful[1] || words[1] || '').toUpperCase();

  let code = primary.slice(0, 3);
  if (code.length < 3 && secondary) {
    code = (code + secondary).slice(0, 3);
  }
  code = code.padEnd(3, 'X');

  if (!usedCodes || !usedCodes.has(code)) {
    usedCodes?.add(code);
    return code;
  }

  // 撞码消歧：尝试首字母 + 第三/四字母或第二词首字母
  const candidates: string[] = [];
  if (secondary) {
    candidates.push((primary.slice(0, 2) + secondary[0]).slice(0, 3));
    candidates.push((primary[0] + secondary.slice(0, 2)).slice(0, 3));
  }
  if (primary.length >= 4) {
    candidates.push(primary[0] + primary[2] + primary[3]);
    candidates.push(primary[0] + primary[1] + primary[primary.length - 1]);
  }
  for (const c of candidates) {
    const clean = c.toUpperCase().padEnd(3, 'X').slice(0, 3);
    if (!usedCodes.has(clean)) {
      usedCodes.add(clean);
      return clean;
    }
  }
  usedCodes.add(code);
  return code;
}

export function makeChineseShortName(placeZh: string, fullZh: string): string {
  const cleanPlace = placeZh.replace(/^(皇家|新|大|铁血|东方|北境|南粤|西域|华东|中州)/, '').trim();
  const base = cleanPlace.length >= 2 ? cleanPlace : fullZh;
  return base.slice(0, base.length >= 3 && /^[瓦尔诺斯帕尔埃森里奥萨尔布拉]/.test(base) ? 3 : 2);
}
