/**
 * 一档定制引擎 · 中国（CN）
 * 完整保留 packages/core/src/namePool.ts 的 34 省市地域词 + 7 大主题池 + 修饰词 + 35%/65% 两三字与复姓规则，
 * 并补全拼音/英文双语映射与 shortName 生成。
 */

import {
  MALE_CHARS,
  REGIONAL_KEYWORDS,
  SURNAMES,
  TEAM_MODIFIERS,
  TEAM_SUFFIXES,
  TEAM_THEMES,
} from '../../namePool';
import { isBlacklistedClubName, isBlacklistedPlayerName, makeEnglishShortCode } from '../blacklist';
import { GeneratedBilingualName, GeneratedClubIdentity, RegionDescriptor } from '../types';

export const CN_DESCRIPTOR: RegionDescriptor = {
  id: 'CN',
  tier: 1,
  group: 'featured',
  label: { zh: '中国', en: 'China' },
  nameOrder: 'family_first',
  nameSeparator: { zh: '', en: ' ' },
};

const SURNAME_PINYIN: Record<string, string> = {
  '王': 'Wang', '李': 'Li', '张': 'Zhang', '刘': 'Liu', '陈': 'Chen', '杨': 'Yang', '赵': 'Zhao', '黄': 'Huang',
  '周': 'Zhou', '吴': 'Wu', '徐': 'Xu', '孙': 'Sun', '胡': 'Hu', '朱': 'Zhu', '高': 'Gao', '林': 'Lin',
  '何': 'He', '郭': 'Guo', '马': 'Ma', '罗': 'Luo', '梁': 'Liang', '宋': 'Song', '郑': 'Zheng', '谢': 'Xie',
  '韩': 'Han', '唐': 'Tang', '冯': 'Feng', '于': 'Yu', '董': 'Dong', '萧': 'Xiao', '程': 'Cheng', '曹': 'Cao',
  '袁': 'Yuan', '邓': 'Deng', '许': 'Xu', '傅': 'Fu', '沈': 'Shen', '曾': 'Zeng', '彭': 'Peng', '吕': 'Lyu',
  '苏': 'Su', '卢': 'Lu', '蒋': 'Jiang', '蔡': 'Cai', '贾': 'Jia', '丁': 'Ding', '魏': 'Wei', '薛': 'Xue',
  '叶': 'Ye', '阎': 'Yan', '余': 'Yu', '潘': 'Pan', '杜': 'Du', '戴': 'Dai', '夏': 'Xia', '钟': 'Zhong',
  '汪': 'Wang', '田': 'Tian', '任': 'Ren', '姜': 'Jiang', '范': 'Fan', '方': 'Fang', '石': 'Shi', '姚': 'Yao',
  '谭': 'Tan', '廖': 'Liao', '邹': 'Zou', '熊': 'Xiong', '金': 'Jin', '陆': 'Lu', '郝': 'Hao', '孔': 'Kong',
  '白': 'Bai', '崔': 'Cui', '康': 'Kang', '毛': 'Mao', '邱': 'Qiu', '秦': 'Qin', '江': 'Jiang', '史': 'Shi',
  '顾': 'Gu', '侯': 'Hou', '邵': 'Shao', '孟': 'Meng', '龙': 'Long', '万': 'Wan', '段': 'Duan', '钱': 'Qian',
  '汤': 'Tang', '尹': 'Yin', '黎': 'Li', '易': 'Yi', '常': 'Chang', '武': 'Wu', '乔': 'Qiao', '贺': 'He',
  '赖': 'Lai', '龚': 'Gong', '文': 'Wen', '庞': 'Pang', '樊': 'Fan', '兰': 'Lan', '殷': 'Yin', '施': 'Shi',
  '陶': 'Tao', '洪': 'Hong', '温': 'Wen', '安': 'An', '牛': 'Niu', '岳': 'Yue', '翟': 'Zhai', '严': 'Yan',
  '霍': 'Huo', '管': 'Guan', '莫': 'Mo', '涂': 'Tu', '俞': 'Yu', '焦': 'Jiao', '肖': 'Xiao', '伍': 'Wu',
  '裴': 'Pei', '左': 'Zuo', '欧': 'Ou', '雷': 'Lei', '鲍': 'Bao', '祝': 'Zhu', '柳': 'Liu', '符': 'Fu',
  '舒': 'Shu', '路': 'Lu', '童': 'Tong', '梅': 'Mei', '盛': 'Sheng', '季': 'Ji', '骆': 'Luo', '娄': 'Lou',
  '向': 'Xiang', '邢': 'Xing', '晏': 'Yan', '齐': 'Qi', '申': 'Shen', '葛': 'Ge', '翁': 'Weng', '荀': 'Xun',
  '苗': 'Miao', '柴': 'Chai', '邬': 'Wu', '耿': 'Geng', '卜': 'Bu', '牟': 'Mou', '章': 'Zhang', '颜': 'Yan',
  '宁': 'Ning', '裘': 'Qiu', '阮': 'Ruan', '沙': 'Sha', '桂': 'Gui', '甘': 'Gan', '辛': 'Xin', '司': 'Si',
  '燕': 'Yan', '覃': 'Qin', '欧阳': 'Ouyang', '司马': 'Sima', '上官': 'Shangguan', '诸葛': 'Zhuge',
  '东方': 'Dongfang', '皇甫': 'Huangfu', '尉迟': 'Yuchi', '公孙': 'Gongsun', '令狐': 'Linghu',
  '宇文': 'Yuwen', '慕容': 'Murong', '司徒': 'Situ', '南宫': 'Nangong', '夏侯': 'Xiahou',
};

const CHAR_PINYIN: Record<string, string> = {
  '伟': 'wei', '强': 'qiang', '磊': 'lei', '军': 'jun', '勇': 'yong', '杰': 'jie', '涛': 'tao', '明': 'ming',
  '超': 'chao', '华': 'hua', '刚': 'gang', '辉': 'hui', '鹏': 'peng', '斌': 'bin', '波': 'bo', '宇': 'yu',
  '浩': 'hao', '凯': 'kai', '健': 'jian', '俊': 'jun', '帅': 'shuai', '飞': 'fei', '亮': 'liang', '威': 'wei',
  '龙': 'long', '翔': 'xiang', '林': 'lin', '峰': 'feng', '毅': 'yi', '昊': 'hao', '阳': 'yang', '东': 'dong',
  '志': 'zhi', '平': 'ping', '建': 'jian', '国': 'guo', '文': 'wen', '博': 'bo', '晨': 'chen', '旭': 'xu',
  '海': 'hai', '天': 'tian', '星': 'xing', '雨': 'yu', '风': 'feng', '云': 'yun', '雷': 'lei', '电': 'dian',
  '雪': 'xue', '川': 'chuan', '山': 'shan', '河': 'he', '江': 'jiang', '洋': 'yang', '岭': 'ling', '岩': 'yan',
  '石': 'shi', '松': 'song', '柏': 'bai', '杨': 'yang', '柳': 'liu', '枫': 'feng', '森': 'sen', '金': 'jin',
  '铁': 'tie', '钢': 'gang', '锋': 'feng', '剑': 'jian', '虎': 'hu', '豹': 'bao', '狮': 'shi', '鹰': 'ying',
  '鹤': 'he', '智': 'zhi', '聪': 'cong', '睿': 'rui', '哲': 'zhe', '德': 'de', '仁': 'ren', '义': 'yi',
  '信': 'xin', '诚': 'cheng', '正': 'zheng', '安': 'an', '康': 'kang', '宁': 'ning', '顺': 'shun', '和': 'he',
  '祥': 'xiang', '瑞': 'rui', '成': 'cheng', '功': 'gong', '胜': 'sheng', '利': 'li', '荣': 'rong', '兴': 'xing',
  '英': 'ying', '雄': 'xiong', '豪': 'hao', '贤': 'xian', '良': 'liang', '轩': 'xuan', '逸': 'yi', '然': 'ran',
  '恒': 'heng', '泽': 'ze', '铭': 'ming', '渊': 'yuan', '航': 'hang', '远': 'yuan', '达': 'da', '通': 'tong',
  '迅': 'xun', '捷': 'jie', '坤': 'kun', '乾': 'qian', '震': 'zhen', '元': 'yuan', '彬': 'bin', '宏': 'hong',
  '弘': 'hong', '洪': 'hong', '鸿': 'hong', '承': 'cheng', '城': 'cheng', '程': 'cheng', '子': 'zi', '梓': 'zi',
  '锐': 'rui', '辰': 'chen', '宸': 'chen', '忱': 'chen', '一': 'yi', '鑫': 'xin', '品': 'pin', '众': 'zhong',
};

const REGION_EN_MAP: Record<string, string> = {
  '北京': 'Beijing', '上海': 'Shanghai', '天津': 'Tianjin', '重庆': 'Chongqing', '河北': 'Hebei',
  '石家庄': 'Shijiazhuang', '唐山': 'Tangshan', '保定': 'Baoding', '秦皇岛': 'Qinhuangdao', '邯郸': 'Handan',
  '山西': 'Shanxi', '太原': 'Taiyuan', '大同': 'Datong', '内蒙古': 'Neimenggu', '呼和浩特': 'Hohhot',
  '包头': 'Baotou', '鄂尔多斯': 'Ordos', '辽宁': 'Liaoning', '沈阳': 'Shenyang', '大连': 'Dalian',
  '鞍山': 'Anshan', '吉林': 'Jilin', '长春': 'Changchun', '延边': 'Yanbian', '黑龙江': 'Heilongjiang',
  '哈尔滨': 'Harbin', '大庆': 'Daqing', '齐齐哈尔': 'Qiqihar', '江苏': 'Jiangsu', '南京': 'Nanjing',
  '苏州': 'Suzhou', '无锡': 'Wuxi', '常州': 'Changzhou', '南通': 'Nantong', '徐州': 'Xuzhou', '扬州': 'Yangzhou',
  '浙江': 'Zhejiang', '杭州': 'Hangzhou', '宁波': 'Ningbo', '温州': 'Wenzhou', '绍兴': 'Shaoxing',
  '嘉兴': 'Jiaxing', '金华': 'Jinhua', '安徽': 'Anhui', '合肥': 'Hefei', '芜湖': 'Wuhu', '黄山': 'Huangshan',
  '福建': 'Fujian', '福州': 'Fuzhou', '厦门': 'Xiamen', '泉州': 'Quanzhou', '江西': 'Jiangxi', '南昌': 'Nanchang',
  '九江': 'Jiujiang', '赣州': 'Ganzhou', '景德镇': 'Jingdezhen', '山东': 'Shandong', '济南': 'Jinan',
  '青岛': 'Qingdao', '烟台': 'Yantai', '淄博': 'Zibo', '潍坊': 'Weifang', '威海': 'Weihai', '台湾': 'Taiwan',
  '台北': 'Taipei', '高雄': 'Kaohsiung', '河南': 'Henan', '郑州': 'Zhengzhou', '洛阳': 'Luoyang', '开封': 'Kaifeng',
  '湖北': 'Hubei', '武汉': 'Wuhan', '宜昌': 'Yichang', '襄阳': 'Xiangyang', '湖南': 'Hunan', '长沙': 'Changsha',
  '株洲': 'Zhuzhou', '岳阳': 'Yueyang', '广东': 'Guangdong', '广州': 'Guangzhou', '深圳': 'Shenzhen',
  '佛山': 'Foshan', '东莞': 'Dongguan', '梅州': 'Meizhou', '珠海': 'Zhuhai', '广西': 'Guangxi', '南宁': 'Nanning',
  '桂林': 'Guilin', '柳州': 'Liuzhou', '海南': 'Hainan', '海口': 'Haikou', '三亚': 'Sanya', '香港': 'Hong Kong',
  '澳门': 'Macau', '四川': 'Sichuan', '成都': 'Chengdu', '绵阳': 'Mianyang', '宜宾': 'Yibin', '贵州': 'Guizhou',
  '贵阳': 'Guiyang', '遵义': 'Zunyi', '云南': 'Yunnan', '昆明': 'Kunming', '大理': 'Dali', '玉溪': 'Yuxi',
  '西藏': 'Tibet', '拉萨': 'Lhasa', '林芝': 'Nyingchi', '陕西': 'Shaanxi', '西安': 'Xian', '宝鸡': 'Baoji',
  '延安': 'Yanan', '甘肃': 'Gansu', '兰州': 'Lanzhou', '敦煌': 'Dunhuang', '青海': 'Qinghai', '西宁': 'Xining',
  '宁夏': 'Ningxia', '银川': 'Yinchuan', '新疆': 'Xinjiang', '乌鲁木齐': 'Urumqi', '喀什': 'Kashgar', '伊犁': 'Yili',
};

const THEME_CATEGORY_EN: Record<string, string[]> = {
  animal: ['Tigers', 'Eagles', 'Wolves', 'Panthers', 'Lions', 'Dragons', 'Hawks', 'Falcons', 'Foxes', 'Whales'],
  nature: ['Thunder', 'Storm', 'Lightning', 'Blaze', 'Tide', 'Aurora', 'Glacier', 'Galaxy', 'Tempest', 'Comet'],
  wuxia: ['Blades', 'Shields', 'Lancers', 'Rangers', 'Guards', 'Vanguard', 'Knights', 'Arrows', 'Horsemen', 'Valor'],
  glory: ['Glory', 'Legends', 'Royals', 'Crown', 'Triumph', 'Heroes', 'Titans', 'Apex', 'Eternal', 'Sovereign'],
  time: ['Dawn', 'Horizon', 'Sunrise', 'Nova', 'Starlight', 'Solstice', 'Daybreak', 'Zenith', 'Eclipse', 'Spark'],
  industry: ['Port', 'Ironworks', 'Miners', 'Dockers', 'Steel', 'Beacon', 'Foundry', 'Rail', 'Shipyard', 'Harbor'],
  spirit: ['Pioneers', 'Strikers', 'Red Star', 'Blue Shield', 'Torch', 'Dynamos', 'Spirit', 'Charge', 'Force', 'Pulse'],
};

const MODIFIER_EN_MAP: Record<string, string> = {
  '皇家': 'Real', '新': 'New', '大': 'Grand', '铁血': 'Iron', '东方': 'Eastern',
  '北境': 'Northern', '南粤': 'Southern', '西域': 'Western', '华东': 'Huadong', '中州': 'Central',
};

const SUFFIX_EN_MAP: Record<string, string> = {
  'FC': 'FC', '联队': 'United', '竞技': 'Athletic', '足球俱乐部': 'FC', '战队': 'SC', '军团': 'Legion',
  '联合': 'United', '城': 'City', '流浪者': 'Rovers', '体育': 'Sporting', '人': 'Wanderers', '青年': 'Youth', '队': 'FC',
};

const CN_PALETTES: Array<[string, string]> = [
  ['#DC2626', '#FACC15'], ['#2563EB', '#F8FAFC'], ['#EA580C', '#1E293B'],
  ['#15803D', '#FDE047'], ['#0284C7', '#F8FAFC'], ['#B91C1C', '#F59E0B'],
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function generateCnPlayerName(usedNames?: Set<string>): GeneratedBilingualName {
  for (let attempt = 0; attempt < 25; attempt++) {
    const surname = pick(SURNAMES);
    const isCompound = surname.length > 1;
    const twoCharGiven = !isCompound && Math.random() < 0.65;
    const c1 = pick(MALE_CHARS);
    const c2 = twoCharGiven ? (() => {
      let x = pick(MALE_CHARS);
      if (x === c1) x = pick(MALE_CHARS);
      return x;
    })() : '';

    const zh = `${surname}${c1}${c2}`;
    const sPy = SURNAME_PINYIN[surname] || 'Li';
    const gPy = cap(`${CHAR_PINYIN[c1] || 'wei'}${c2 ? (CHAR_PINYIN[c2] || 'jie') : ''}`);
    const en = `${sPy} ${gPy}`;

    if (isBlacklistedPlayerName(zh, en)) continue;
    if (!usedNames || (!usedNames.has(zh) && !usedNames.has(en))) {
      usedNames?.add(zh);
      usedNames?.add(en);
      return { zh, en };
    }
  }
  return { zh: '林致远', en: 'Lin Zhiyuan' };
}

export function generateCnClubIdentity(usedNames?: Set<string>): GeneratedClubIdentity {
  const themeKeys = Object.keys(TEAM_THEMES);
  for (let attempt = 0; attempt < 40; attempt++) {
    const reg = pick(REGIONAL_KEYWORDS);
    const themeKey = pick(themeKeys);
    const themeZh = pick(TEAM_THEMES[themeKey]);
    const themeEn = pick(THEME_CATEGORY_EN[themeKey] || THEME_CATEGORY_EN.glory);
    const suffixZh = pick(TEAM_SUFFIXES);
    const suffixEn = SUFFIX_EN_MAP[suffixZh] || 'FC';
    const regEn = REGION_EN_MAP[reg.region] || 'Huahai';

    const roll = Math.random();
    let zh: string;
    let en: string;
    let shortZh: string;

    if (roll < 0.42) {
      zh = `${reg.region}${themeZh}${suffixZh}`;
      en = `${regEn} ${themeEn} ${suffixEn}`;
      shortZh = reg.region.slice(0, 2);
    } else if (roll < 0.70) {
      const kw = pick(reg.keywords);
      zh = `${kw}${themeZh}${suffixZh}`;
      en = `${regEn} ${themeEn}`;
      shortZh = kw.slice(0, 2);
    } else if (roll < 0.86) {
      const kw = pick(reg.keywords);
      zh = `${reg.region}${kw}${suffixZh}`;
      en = `${regEn} ${suffixEn}`;
      shortZh = reg.region.slice(0, 2);
    } else {
      const modZh = pick(TEAM_MODIFIERS);
      const modEn = MODIFIER_EN_MAP[modZh] || 'New';
      zh = `${modZh}${reg.region}${themeZh}${suffixZh}`;
      en = `${modEn} ${regEn} ${suffixEn}`;
      shortZh = reg.region.slice(0, 2);
    }

    if (isBlacklistedClubName(zh, en)) continue;
    if (!usedNames || (!usedNames.has(zh) && !usedNames.has(en))) {
      usedNames?.add(zh);
      usedNames?.add(en);
      const [primaryColor, secondaryColor] = pick(CN_PALETTES);
      return {
        name: { zh, en },
        shortName: { zh: shortZh, en: makeEnglishShortCode(regEn, en) },
        primaryColor,
        secondaryColor,
      };
    }
  }
  return {
    name: { zh: '华海联队', en: 'Huahai United' },
    shortName: { zh: '华海', en: 'HUA' },
    primaryColor: '#DC2626',
    secondaryColor: '#FACC15',
  };
}
