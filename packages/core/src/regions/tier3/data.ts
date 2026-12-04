/**
 * 三档（Tier 3 · 轻量模板 / 语系共享引擎）全球其余国家/地区词库
 * 复用邻近或同语系一/二档姓名池，叠加少量本国特色姓氏与虚构城市表，单国仅 ~2KB。
 */

import { BilingualToken, LightRegionData, RegionGroup } from '../types';

function parseTokens(raw: string): BilingualToken[] {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(item => {
      const [en, zh] = item.split('|');
      return { en: en.replace(/_/g, ' '), zh: (zh || en).replace(/_/g, ' ') };
    });
}

interface CompactTier3Spec {
  id: string;
  zh: string;
  en: string;
  group: RegionGroup;
  fallbackNamePoolId: string;
  extraSurnames?: string;
  cities: string;
}

const SPECS: CompactTier3Spec[] = [
  { id: 'NOR', zh: '挪威', en: 'Norway', group: 'europe', fallbackNamePoolId: 'SWE', extraSurnames: 'Solberg|索尔贝格 Haugen|豪根 Hagen|哈根 Johannessen|约翰内森 Bakke|巴克 Ødegaard|厄德高 Berge|贝格', cities: 'Nordfjord|北峡湾 Solvik|索尔维克 Brevik|布雷维克 Kystby|海滨城 Dalheim|达尔海姆 Fjordnes|峡角' },
  { id: 'FIN', zh: '芬兰', en: 'Finland', group: 'europe', fallbackNamePoolId: 'SWE', extraSurnames: 'Korhonen|科尔霍宁 Virtanen|维尔塔宁 Mäkinen|迈基宁 Nieminen|涅米宁 Laine|莱内 Heikkinen|海基宁 Koskinen|科斯基宁', cities: 'Valojärvi|光湖 Sinilahti|蓝湾 Metsälinna|林堡 Pohjola|北境 Kiviportti|石港 Lumikangas|雪原' },
  { id: 'CZE', zh: '捷克', en: 'Czechia', group: 'europe', fallbackNamePoolId: 'POL', extraSurnames: 'Novák|诺瓦克 Svoboda|斯沃博达 Novotný|诺沃特尼 Dvořák|德沃夏克 Černý|切尔尼 Procházka|普罗哈兹卡 Souček|绍切克', cities: 'Bílý_Hrad|白堡 Nové_Pole|新原 Zlatá_Hora|金山 Modrá_Řeka|蓝河 Starý_Most|古桥 Skalní_Dvůr|石庭' },
  { id: 'GRE', zh: '希腊', en: 'Greece', group: 'europe', fallbackNamePoolId: 'ITA', extraSurnames: 'Papadopoulos|帕帕多普洛斯 Vlachos|弗拉霍斯 Georgiou|乔治乌 Nikolaou|尼古拉乌 Dimitriou|季米特里乌 Ioannou|约安努 Pavlidis|帕夫利季斯', cities: 'Aegea|爱琴 Solis|索利斯 Pelagos|佩拉戈斯 Helios|赫利俄斯 Kastro|卡斯特罗 Thalas|塔拉斯' },
  { id: 'ROU', zh: '罗马尼亚', en: 'Romania', group: 'europe', fallbackNamePoolId: 'ITA', extraSurnames: 'Popa|波帕 Popescu|波佩斯库 Radu|拉杜 Ionescu|约内斯库 Dumitru|杜米特鲁 Stoica|斯托伊卡 Stanciu|斯坦丘', cities: 'Carpatia|喀尔巴阡 Dunărea|多瑙河 Dealul_Verde|绿丘 Cetatea_Nouă|新城 Valea_Albă|白谷 Râul_Clar|清河' },
  { id: 'SRB', zh: '塞尔维亚', en: 'Serbia', group: 'europe', fallbackNamePoolId: 'CRO', extraSurnames: 'Jovanović|约万诺维奇 Petrović|彼得罗维奇 Nikolić|尼科利奇 Marković|马尔科维奇 Đorđević|乔尔杰维奇 Stojanović|斯托亚诺维奇 Mitrović|米特罗维奇', cities: 'Beli_Grad|白城 Morava|莫拉瓦 Zvezda_Polje|星原 Gora_Nova|新山 Dunav_Luka|多瑙港 Kamen_Most|石桥' },
  { id: 'UKR', zh: '乌克兰', en: 'Ukraine', group: 'europe', fallbackNamePoolId: 'POL', extraSurnames: 'Shevchenko|舍甫琴科 Bondarenko|邦达连科 Kovalenko|科瓦连科 Boyko|博伊科 Tkachenko|特卡琴科 Kravchenko|克拉夫琴科 Zinchenko|津琴科', cities: 'Dnipro_Star|第聂伯星 Steppe_City|草原城 Zorya_Nova|新曙光 Karpaty_Vale|喀尔巴谷 Chorna_Gora|黑山 Sloboda|斯洛博达' },
  { id: 'CHI', zh: '智利', en: 'Chile', group: 'americas', fallbackNamePoolId: 'ARG', extraSurnames: 'Muñoz|穆尼奥斯 Rojas|罗哈斯 Díaz|迪亚斯 Contreras|孔特雷拉斯 Valenzuela|巴伦苏埃拉 Vidal|比达尔 Bravo|布拉沃', cities: 'Andes_Sur|南安第斯 Costa_Azul|蓝岸 Valle_Sol|太阳谷 Puerto_Viento|风港 Monte_Claro|明山 Bahía_Verde|绿湾' },
  { id: 'PER', zh: '秘鲁', en: 'Peru', group: 'americas', fallbackNamePoolId: 'COL', extraSurnames: 'Quispe|基斯佩 Flores|弗洛雷斯 Sánchez|桑切斯 Mendoza|门多萨 Chávez|查韦斯 Guerrero|格雷罗 Tapia|塔皮亚', cities: 'Inti_Sol|太阳城 Sierra_Alta|高岭 Costa_Brava|狂岸 Valle_Oro|金谷 Puerto_Mar|海港 Piedra_Blanca|白石' },
  { id: 'ECU', zh: '厄瓜多尔', en: 'Ecuador', group: 'americas', fallbackNamePoolId: 'COL', extraSurnames: 'Zambrano|桑布拉诺 Vera|维拉 Cedeño|塞德尼奥 Caicedo|凯塞多 Valencia|巴伦西亚 Estupiñán|埃斯图皮尼安 Hincapié|因卡皮耶', cities: 'Linea_Sol|赤道城 Sierra_Verde|绿山 Bahía_Clara|明湾 Rio_Norte|北河 Monte_Azul|蓝峰 Puerto_Sol|阳港' },
  { id: 'CAN', zh: '加拿大', en: 'Canada', group: 'americas', fallbackNamePoolId: 'USA', extraSurnames: 'Tremblay|特伦布莱 Gagnon|加尼翁 Roy|罗伊 Bouchard|布沙尔 Davies|戴维斯 Larin|拉林 Eustáquio|欧斯塔基奥', cities: 'Maple_Bay|枫湾 North_Harbor|北港 Timber_Ridge|林岭 Glacier_Peak|冰峰 River_Bend|河湾 Cedar_Point|雪松角' },
  { id: 'CRC', zh: '哥斯达黎加', en: 'Costa Rica', group: 'americas', fallbackNamePoolId: 'MEX', extraSurnames: 'Mora|莫拉 Rojas|罗哈斯 Vargas|巴尔加斯 Segura|塞古拉 Solís|索利斯 Navas|纳瓦斯 Campbell|坎贝尔', cities: 'Pura_Vista|清景 Costa_Verde|绿岸 Valle_Central|中谷 Puerto_Azul|蓝港 Sol_Tico|蒂科阳 Sierra_Mar|海山' },
  { id: 'THA', zh: '泰国', en: 'Thailand', group: 'asia_africa', fallbackNamePoolId: 'JPN', extraSurnames: 'Srisai|西赛 Chaiyawat|猜亚瓦 Boonmathan|本马探 Songkrasin|颂克拉辛 Dangda|当达 Yooyen|尤延 Supachok|素巴楚', cities: 'Chao_Bay|昭披耶湾 Siam_Star|暹罗星 Golden_Lotus|金莲 Emerald_Port|翠港 River_Dawn|河晓 Orchid_Vale|兰谷' },
  { id: 'VIE', zh: '越南', en: 'Vietnam', group: 'asia_africa', fallbackNamePoolId: 'CN', extraSurnames: 'Nguyen|阮 Tran|陈 Le|黎 Pham|范 Hoang|黄 Vu|武 Dang|邓', cities: 'Red_River|红河 Lotus_Bay|莲湾 Jade_Harbor|玉港 Dragon_Coast|龙岸 Pearl_Delta|珠洲 Sun_Citadel|阳城' },
  { id: 'IDN', zh: '印度尼西亚', en: 'Indonesia', group: 'asia_africa', fallbackNamePoolId: 'JPN', extraSurnames: 'Santoso|桑托索 Wijaya|维贾亚 Pratama|普拉塔马 Saputra|萨普特拉 Hidayat|希达亚特 Arhan|阿尔汗 Ferdinan|费尔迪南', cities: 'Garuda_Bay|神鹰湾 Java_Star|爪哇星 Coral_Isle|珊瑚岛 Archipelago|群岛 Nusantara|努桑塔拉 Emerald_Sea|翠海' },
  { id: 'IRN', zh: '伊朗', en: 'Iran', group: 'asia_africa', fallbackNamePoolId: 'SAU', extraSurnames: 'Mohammadi|穆罕默迪 Hosseini|侯赛尼 Rezaei|礼萨伊 Karimi|卡里米 Taremi|塔雷米 Azmoun|阿兹蒙 Jahanbakhsh|贾汉巴赫什', cities: 'Persia_Star|波斯星 Alborz|厄尔布尔士 Caspian_Port|里海港 Zagros|扎格罗斯 Rose_Vale|玫瑰谷 Sun_Citadel|阳堡' },
  { id: 'QAT', zh: '卡塔尔', en: 'Qatar', group: 'asia_africa', fallbackNamePoolId: 'SAU', extraSurnames: 'Al-Thani|阿勒萨尼 Al-Sulaiti|苏莱提 Al-Kuwari|库瓦里 Al-Marri|马里 Afif|阿菲夫 Ali|阿里 Al-Haydos|海多斯', cities: 'Pearl_Bay|珍珠湾 Dune_Star|沙丘星 Gulf_Crescent|海湾新月 Mirage_City|海市 Oasis_Port|绿洲港 Falcon_Crest|猎鹰峰' },
  { id: 'SEN', zh: '塞内加尔', en: 'Senegal', group: 'asia_africa', fallbackNamePoolId: 'FRA', extraSurnames: 'Diop|迪奥普 Ndiaye|恩迪亚耶 Diallo|迪亚洛 Fall|法尔 Sarr|萨尔 Gueye|盖耶 Koulibaly|库利巴利', cities: 'Teranga|特兰加 Sahel_Star|萨赫勒星 Baobab_Bay|猴面包湾 Atlantic_Port|大西洋港 Lion_Coast|雄狮岸 Dakar_Vale|达喀尔谷' },
  { id: 'GHA', zh: '加纳', en: 'Ghana', group: 'asia_africa', fallbackNamePoolId: 'NGA', extraSurnames: 'Mensah|门萨 Boateng|博阿滕 Owusu|奥乌苏 Appiah|阿皮亚 Mensah|门萨 Kudus|库杜斯 Partey|帕尔特伊', cities: 'Gold_Coast|黄金海岸 Volta_Star|沃尔特星 Black_Star|黑星 Ashanti_Vale|阿散蒂谷 Cape_Harbor|海角港 Sun_Savannah|阳原' },
  { id: 'CIV', zh: '科特迪瓦', en: 'Ivory Coast', group: 'asia_africa', fallbackNamePoolId: 'FRA', extraSurnames: 'Koné|科内 Kouassi|夸西 Traoré|特拉奥雷 Bamba|班巴 Kessié|凯西 Haller|阿莱 Sangaré|桑加雷', cities: 'Ivory_Bay|象牙湾 Lagoon_City|泻湖城 Palm_Coast|棕榈岸 Bandama|班达马 Emerald_Port|翠港 Ivory_Star|象牙星' },
  { id: 'RSA', zh: '南非', en: 'South Africa', group: 'asia_africa', fallbackNamePoolId: 'ENG', extraSurnames: 'Dlamini|德拉米尼 Nkosi|恩科西 Ndlovu|恩德洛武 Khumalo|库马洛 Botha|博塔 Van_der_Merwe|范德梅韦 Tau|陶', cities: 'Cape_Star|好望星 Highveld|高草原 Table_Bay|桌湾 Karoo_Ridge|卡鲁岭 Kruger_Vale|克鲁格谷 Rainbow_Port|彩虹港' },
  { id: 'NZL', zh: '新西兰', en: 'New Zealand', group: 'asia_africa', fallbackNamePoolId: 'AUS', extraSurnames: 'Smith|史密斯 Wilson|威尔逊 Williams|威廉姆斯 Taylor|泰勒 Wood|伍德 Cacace|卡卡切 Singh|辛格', cities: 'Aotearoa|白云城 Tasman_Bay|塔斯曼湾 Southern_Fjord|南峡湾 Kiwi_Harbor|几维港 Silver_Fern|银蕨 Alpine_Vale|雪山谷' },
];

export const TIER3_REGIONS: LightRegionData[] = SPECS.map(spec => ({
  descriptor: {
    id: spec.id,
    tier: 3,
    group: spec.group,
    label: { zh: spec.zh, en: spec.en },
    nameOrder: 'given_first',
    nameSeparator: { zh: '·', en: ' ' },
    fallbackNamePoolId: spec.fallbackNamePoolId,
  },
  extraSurnames: spec.extraSurnames ? parseTokens(spec.extraSurnames) : undefined,
  cities: parseTokens(spec.cities),
}));

export const TIER3_REGION_MAP: Record<string, LightRegionData> = Object.fromEntries(
  TIER3_REGIONS.map(r => [r.descriptor.id, r])
);
