/**
 * 一档定制引擎 · ENG / ESP / GER / BRA / JPN
 * 每个一档地区拥有专属构词语法、双语高频词库、特色命名习惯与经典球衣色盘。
 */

import { isBlacklistedClubName, isBlacklistedPlayerName, makeChineseShortName, makeEnglishShortCode } from '../blacklist';
import { BilingualToken, GeneratedBilingualName, GeneratedClubIdentity, RegionDescriptor } from '../types';

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 紧凑双语词表解析器：格式为 "en|zh" */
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

// ==================== 1. ENG（英格兰 · 一档） ====================
export const ENG_DESCRIPTOR: RegionDescriptor = {
  id: 'ENG',
  tier: 1,
  group: 'featured',
  label: { zh: '英格兰', en: 'England' },
  nameOrder: 'given_first',
  nameSeparator: { zh: '·', en: ' ' },
};

const ENG_GIVEN = parseTokens(`
Oliver|奥利弗 Jack|杰克 Harry|哈里 George|乔治 Noah|诺亚 Charlie|查理 Leo|利奥 Arthur|亚瑟
Oscar|奥斯卡 Henry|亨利 Archie|阿奇 Alfie|阿尔菲 Theo|西奥 Freddie|弗雷迪 Thomas|托马斯 William|威廉
James|詹姆斯 Lucas|卢卡斯 Ethan|伊桑 Mason|梅森 Logan|洛根 Harrison|哈里森 Sebastian|塞巴斯蒂安 Finley|芬利
Max|麦克斯 Edward|爱德华 Joseph|约瑟夫 Samuel|塞缪尔 Daniel|丹尼尔 Benjamin|本杰明 Luke|卢克 Callum|卡勒姆
Liam|利亚姆 Ryan|瑞安 Nathan|内森 Connor|康纳 Aaron|亚伦 Jordan|乔丹 Kyle|凯尔 Reece|里斯
Harvey|哈维 Owen|欧文 Lewis|刘易斯 Sam|山姆 Alex|亚历克斯 Ben|本 Jake|杰克 Tyler|泰勒
Kieran|基兰 Declan|德克兰 Marcus|马库斯 Toby|托比 Louie|路易斯 Ellis|埃利斯 Morgan|摩根 Jayden|杰登
Dylan|迪伦 Elliot|埃利奥特 Adam|亚当 Matthew|马修 Joshua|约书亚 Cameron|卡梅隆 Billy|比利 Bobby|博比
`);

const ENG_SURNAMES = parseTokens(`
Smith|史密斯 Jones|琼斯 Taylor|泰勒 Brown|布朗 Williams|威廉姆斯 Wilson|威尔逊 Johnson|约翰逊 Davies|戴维斯
Robinson|罗宾逊 Wright|赖特 Thompson|汤普森 Evans|埃文斯 Walker|沃克 White|怀特 Roberts|罗伯茨 Green|格林
Hall|霍尔 Wood|伍德 Jackson|杰克逊 Clarke|克拉克 Patel|帕特尔 Khan|汗 Lewis|刘易斯 James|詹姆斯
Phillips|菲利普斯 Mason|梅森 Mitchell|米切尔 Rose|罗斯 Davis|戴维斯 Cox|考克斯 Alexander|亚历山大 Ward|沃德
Turner|特纳 Hill|希尔 Moore|摩尔 Clark|克拉克 Cooper|库珀 Harrison|哈里森 King|金 Baker|贝克
Morris|莫里斯 Morgan|摩根 Allen|艾伦 Martin|马丁 Edwards|爱德华兹 Hughes|休斯 Carter|卡特 Bennett|贝内特
Gray|格雷 Watson|沃森 Brooks|布鲁克斯 Kelly|凯利 Sanders|桑德斯 Price|普莱斯 Foster|福斯特 Powell|鲍威尔
Long|朗 Jenkins|詹金斯 Perry|佩里 Russell|拉塞尔 Sullivan|沙利文 Bell|贝尔 Coleman|科尔曼 Butler|巴特勒
Barnes|巴恩斯 Fisher|费舍尔 Henderson|亨德森 Graham|格雷厄姆 Shaw|肖 Simpson|辛普森 Stevens|斯蒂文斯 Reid|里德
`);

const ENG_PLACE_PRE = parseTokens(`
Oak|橡 Ash|灰 North|诺斯 South|南 West|韦斯特 East|东 Port|港 Mill|磨坊
Red|红 White|白 Black|黑 Green|格林 River|里弗 Kings|国王 Queens|王后 Iron|铁
Stone|斯通 High|海 Broad|布罗德 Fair|费尔 Ald|奥尔德 Bram|布拉姆 Crow|克罗 Hal|哈尔
`);

const ENG_PLACE_SUF = parseTokens(`
bridge|桥 ham|汉姆 ton|顿 ford|福德 field|菲尔德 bury|伯里 mouth|茅斯 wick|威克
well|韦尔 wood|伍德 port|港 stead|斯特德 vale|谷 brook|布鲁克 haven|港湾 caster|卡斯特
`);

const ENG_CLUB_SUF = parseTokens(`
United|联队 Rovers|流浪者 Athletic|竞技 Wanderers|流浪者 Albion|阿尔比恩 City|城 Town|镇 FC|FC Wednesday|星期三 Villa|维拉
`);

const ENG_PALETTES: Array<[string, string]> = [
  ['#DC2626', '#F8FAFC'], ['#2563EB', '#F8FAFC'], ['#7C2D12', '#7DD3FC'],
  ['#0F172A', '#F8FAFC'], ['#15803D', '#FACC15'], ['#0284C7', '#E2E8F0'],
];

// ==================== 2. ESP（西班牙 · 一档） ====================
export const ESP_DESCRIPTOR: RegionDescriptor = {
  id: 'ESP',
  tier: 1,
  group: 'featured',
  label: { zh: '西班牙', en: 'Spain' },
  nameOrder: 'given_first',
  nameSeparator: { zh: '·', en: ' ' },
};

const ESP_GIVEN = parseTokens(`
Mateo|马特奥 Hugo|乌戈 Martín|马丁 Lucas|卢卡斯 Leo|莱奥 Daniel|丹尼尔 Alejandro|亚历杭德罗 Pablo|巴勃罗
Manuel|曼努埃尔 Álvaro|阿尔瓦罗 Adrián|阿德里安 David|大卫 Mario|马里奥 Diego|迭戈 Javier|哈维尔 Marcos|马科斯
Izan|伊赞 Sergio|塞尔吉奥 Carlos|卡洛斯 Jorge|豪尔赫 Raúl|劳尔 Miguel|米格尔 Nicolás|尼古拉斯 Gabriel|加布里埃尔
Gonzalo|贡萨洛 Rubén|鲁本 Iván|伊万 Óscar|奥斯卡 Víctor|维克托 Héctor|埃克托尔 Ángel|安赫尔 Samuel|萨穆埃尔
Iker|伊克尔 Unai|乌奈 Mikel|米克尔 Marc|马克 Pau|保 Eric|埃里克 Ferran|费兰 Arnau|阿尔瑙
Oriol|奥里奥尔 Biel|比尔 Pol|波尔 Rodrigo|罗德里戈 Fernando|费尔南多 Alberto|阿尔贝托 Jesús|赫苏斯 Jaime|海梅
`);

const ESP_SURNAMES = parseTokens(`
García|加西亚 Rodríguez|罗德里格斯 González|冈萨雷斯 Fernández|费尔南德斯 López|洛佩斯 Martínez|马丁内斯 Sánchez|桑切斯 Pérez|佩雷斯
Gómez|戈麦斯 Martín|马丁 Jiménez|希门尼斯 Ruiz|鲁伊斯 Hernández|埃尔南德斯 Díaz|迪亚斯 Moreno|莫雷诺 Muñoz|穆尼奥斯
Álvarez|阿尔瓦雷斯 Romero|罗梅罗 Alonso|阿隆索 Gutiérrez|古铁雷斯 Navarro|纳瓦罗 Torres|托雷斯 Domínguez|多明格斯 Vázquez|巴斯克斯
Ramos|拉莫斯 Gil|吉尔 Ramírez|拉米雷斯 Serrano|塞拉诺 Blanco|布兰科 Molina|莫利纳 Morales|莫拉莱斯 Ortega|奥尔特加
Delgado|德尔加多 Castro|卡斯特罗 Ortiz|奥尔蒂斯 Rubio|鲁比奥 Marín|马林 Sanz|桑斯 Núñez|努涅斯 Iglesias|伊格莱西亚斯
Medina|梅迪纳 Garrido|加里多 Cortés|科尔特斯 Castillo|卡斯蒂略 Santos|桑托斯 Lozano|洛萨诺 Guerrero|格雷罗 Cano|卡诺
Prieto|普列托 Méndez|门德斯 Cruz|克鲁斯 Calvo|卡尔沃 Gallego|加列戈 Vidal|比达尔 León|莱昂 Herrera|埃雷拉
`);

const ESP_PLACE_PRE = parseTokens(`
Valde|瓦尔德 Monte|蒙特 Costa|科斯塔 Sol|索尔 Rio|里奥 Villa|维拉 San|圣 Santa|圣塔
Alba|阿尔巴 Campo|坎波 Torre|托雷 Sierra|谢拉 Puerto|普埃尔托 Mar|马尔 Vega|维加 Peña|佩尼亚
`);

const ESP_PLACE_SUF = parseTokens(`
oro|奥罗 era|埃拉 blanca|布兰卡 verde|维德 real|雷亚尔 mar|马尔 nova|诺瓦 clara|克拉拉
loma|洛马 piedra|皮埃德拉 fuente|富恩特 cruz|克鲁斯 vega|维加 pinar|皮纳尔 sol|索尔 alto|阿尔托
`);

const ESP_PALETTES: Array<[string, string]> = [
  ['#F8FAFC', '#1D4ED8'], ['#DC2626', '#F8FAFC'], ['#1E3A8A', '#DC2626'],
  ['#FACC15', '#1E3A8A'], ['#15803D', '#F8FAFC'], ['#EA580C', '#0F172A'],
];

// ==================== 3. GER（德国 · 一档） ====================
export const GER_DESCRIPTOR: RegionDescriptor = {
  id: 'GER',
  tier: 1,
  group: 'featured',
  label: { zh: '德国', en: 'Germany' },
  nameOrder: 'given_first',
  nameSeparator: { zh: '·', en: ' ' },
};

const GER_GIVEN = parseTokens(`
Lukas|卢卡斯 Leon|莱昂 Finn|芬恩 Jonas|约纳斯 Felix|菲利克斯 Paul|保罗 Maximilian|马克西米利安 Julian|尤利安
Tim|蒂姆 Niklas|尼克拉斯 Jan|扬 Moritz|莫里茨 Florian|弗洛里安 Tobias|托比亚斯 Philipp|菲利普 Simon|西蒙
Fabian|法比安 Nico|尼科 Jannik|扬尼克 Luca|卢卡 Dominik|多米尼克 Sebastian|塞巴斯蒂安 Marvin|马文 Kevin|凯文
Dennis|丹尼斯 Marcel|马塞尔 Stefan|斯特凡 Christian|克里斯蒂安 Patrick|帕特里克 Alexander|亚历山大 Markus|马库斯 Daniel|丹尼尔
Ben|本 Elias|埃利亚斯 Noah|诺亚 Matteo|马特奥 Emil|埃米尔 Anton|安东 Jakob|雅各布 Oskar|奥斯卡
Theo|西奥 Henry|亨利 Liam|利亚姆 Luis|路易斯 Lennart|伦纳特 Hannes|汉内斯 Malte|马尔特 Lars|拉尔斯
`);

const GER_SURNAMES = parseTokens(`
Müller|穆勒 Schmidt|施密特 Schneider|施耐德 Fischer|费舍尔 Weber|韦伯 Meyer|迈尔 Wagner|瓦格纳 Becker|贝克尔
Schulz|舒尔茨 Hoffmann|霍夫曼 Schäfer|舍费尔 Koch|科赫 Bauer|鲍尔 Richter|里希特 Klein|克莱因 Wolf|沃尔夫
Schröder|施罗德 Neumann|诺伊曼 Schwarz|施瓦茨 Zimmermann|齐默尔曼 Braun|布劳恩 Krüger|克吕格尔 Hofmann|霍夫曼 Hartmann|哈特曼
Lange|朗格 Schmitt|施密特 Werner|维尔纳 Schmitz|施密茨 Krause|克劳泽 Meier|迈尔 Lehmann|莱曼 Schmid|施密德
Schulze|舒尔策 Maier|迈尔 Köhler|科勒 Herrmann|赫尔曼 König|柯尼希 Walter|瓦尔特 Mayer|迈尔 Huber|胡贝尔
Kaiser|凯撒 Fuchs|福克斯 Peters|彼得斯 Lang|朗 Scholz|朔尔茨 Möller|默勒 Weiß|魏斯 Jung|荣格
Hahn|哈恩 Schubert|舒伯特 Vogel|福格尔 Friedrich|弗里德里希 Keller|凯勒 Günther|京特 Frank|弗兰克 Berger|贝格尔
`);

const GER_PLACE_PRE = parseTokens(`
Eisen|艾森 Wald|瓦尔德 Stein|施泰因 Berg|贝格 Nord|诺德 Süd|叙德 Neu|诺伊 Alt|阿尔特
Rot|罗特 Schwarz|施瓦茨 Grün|格林 Hohen|霍恩 Ober|奥伯 Unter|温特 Rhein|莱茵 Elb|易北
`);

const GER_PLACE_SUF = parseTokens(`
bach|巴赫 feld|费尔德 burg|堡 berg|贝格 stadt|施塔特 hausen|豪森 dorf|多夫 heim|海姆
tal|塔尔 brück|布吕克 hafen|哈芬 see|塞 kirch|基希 wald|瓦尔德 stein|施泰因 furth|菲尔特
`);

const GER_PREFIXES = ['SV', 'VfB', 'VfL', '1. FC', 'TSV', 'SpVgg', 'Eintracht', 'Borussia'];
const GER_YEARS = ['04', '09', '1899', '1900', '96', '05', '1893'];

const GER_PALETTES: Array<[string, string]> = [
  ['#DC2626', '#F8FAFC'], ['#FACC15', '#0F172A'], ['#15803D', '#F8FAFC'],
  ['#2563EB', '#F8FAFC'], ['#0F172A', '#E2E8F0'], ['#991B1B', '#FDE047'],
];

// ==================== 4. BRA（巴西 · 一档） ====================
export const BRA_DESCRIPTOR: RegionDescriptor = {
  id: 'BRA',
  tier: 1,
  group: 'featured',
  label: { zh: '巴西', en: 'Brazil' },
  nameOrder: 'given_first',
  nameSeparator: { zh: '·', en: ' ' },
};

const BRA_GIVEN = parseTokens(`
Gabriel|加布里埃尔 Lucas|卢卡斯 Matheus|马特乌斯 Pedro|佩德罗 Rafael|拉斐尔 Felipe|费利佩 Bruno|布鲁诺 Guilherme|吉列尔梅
Gustavo|古斯塔沃 Rodrigo|罗德里戈 Thiago|蒂亚戈 Vinicius|维尼修斯 Caio|卡约 Diego|迭戈 Eduardo|爱德华多 Henrique|恩里克
João|若昂 Leonardo|莱昂纳多 Marcelo|马塞洛 Murilo|穆里洛 Renan|雷南 Vitor|维托尔 André|安德烈 Arthur|阿图尔
Bernardo|贝尔纳多 Carlos|卡洛斯 Daniel|丹尼尔 Danilo|达尼洛 Davi|大卫 Enzo|恩佐 Everton|埃弗顿 Fabiano|法比亚诺
Fernando|费尔南多 Igor|伊戈尔 Julio|胡利奥 Kauã|考安 Leandro|莱安德罗 Luan|卢安 Marcos|马科斯 Mateus|马特乌斯
Miguel|米格尔 Otávio|奥塔维奥 Paulo|保罗 Ramon|拉蒙 Ricardo|里卡多 Samuel|萨穆埃尔 Sandro|桑德罗 Yuri|尤里
`);

const BRA_SURNAMES = parseTokens(`
Silva|席尔瓦 Santos|桑托斯 Oliveira|奥利维拉 Souza|索萨 Rodrigues|罗德里格斯 Ferreira|费雷拉 Alves|阿尔维斯 Pereira|佩雷拉
Lima|利马 Gomes|戈麦斯 Costa|科斯塔 Ribeiro|里贝罗 Martins|马丁斯 Carvalho|卡瓦略 Almeida|阿尔梅达 Lopes|洛佩斯
Soares|索阿雷斯 Fernandes|费尔南德斯 Vieira|维埃拉 Barbosa|巴博萨 Rocha|罗查 Dias|迪亚斯 Nascimento|纳西门托 Andrade|安德拉德
Moreira|莫雷拉 Nunes|努内斯 Marques|马奎斯 Machado|马查多 Mendes|门德斯 Freitas|弗雷塔斯 Cardoso|卡多索 Ramos|拉莫斯
Gonçalves|贡萨尔维斯 Santana|桑塔纳 Teixeira|特谢拉 Araújo|阿劳霍 Correia|科雷亚 Pinto|平托 Castro|卡斯特罗 Campos|坎波斯
Moura|莫拉 Cavalcanti|卡瓦尔坎蒂 Azevedo|阿泽维多 Monteiro|蒙泰罗 Batista|巴蒂斯塔 Barros|巴罗斯 Duarte|杜阿尔特 Nogueira|诺盖拉
`);

const BRA_NICKNAMES = parseTokens(`
Lucasinho|卢卡西尼奥 Pedrinho|佩德里尼奥 Gabinho|加比尼奥 Rafinha|拉菲尼亚 Juninho|儒尼尼奥 Paulinho|保利尼奥
Fabinho|法比尼奥 Fernandinho|费尔南迪尼奥 Carlinhos|卡利尼奥斯 Betinho|贝蒂尼奥 Zezinho|泽齐尼奥 Marquinhos|马尔基尼奥斯
Netinho|内蒂尼奥 Ricardinho|里卡迪尼奥 Vitinho|维蒂尼奥 Caiozinho|卡约西尼奥 Luquinhas|卢基尼亚斯 Bruninho|布鲁尼尼奥
`);

const BRA_PLACE_PRE = parseTokens(`
Rio|里奥 Porto|波尔图 Serra|塞拉 Costa|科斯塔 Bela|贝拉 Nova|诺瓦 Vila|维拉 Praia|普拉亚
Monte|蒙特 Sol|索尔 Flor|弗洛尔 Ouro|奥罗 Verde|维德 Alto|阿尔托 Campo|坎波 Lago|拉戈
`);

const BRA_PLACE_SUF = parseTokens(`
mar|马尔 sul|苏尔 norte|诺特 clara|克拉拉 vista|维斯塔 branca|布兰卡 forte|福特 grande|格兰德
real|雷亚尔 dourada|多拉达 nova|诺瓦 alegre|阿莱格里 bela|贝拉 pedra|佩德拉 mata|马塔 vale|瓦莱
`);

const BRA_PALETTES: Array<[string, string]> = [
  ['#15803D', '#FACC15'], ['#DC2626', '#0F172A'], ['#2563EB', '#F8FAFC'],
  ['#0F172A', '#F8FAFC'], ['#059669', '#F8FAFC'], ['#B91C1C', '#F8FAFC'],
];

// ==================== 5. JPN（日本 · 一档） ====================
export const JPN_DESCRIPTOR: RegionDescriptor = {
  id: 'JPN',
  tier: 1,
  group: 'featured',
  label: { zh: '日本', en: 'Japan' },
  nameOrder: 'family_first',
  nameSeparator: { zh: '', en: ' ' },
};

const JPN_SURNAMES = parseTokens(`
Sato|佐藤 Suzuki|铃木 Takahashi|高桥 Tanaka|田中 Watanabe|渡边 Ito|伊藤 Yamamoto|山本 Nakamura|中村
Kobayashi|小林 Kato|加藤 Yoshida|吉田 Yamada|山田 Sasaki|佐佐木 Yamaguchi|山口 Matsumoto|松本 Inoue|井上
Kimura|木村 Hayashi|林 Shimizu|清水 Yamazaki|山崎 Mori|森 Abe|阿部 Ikeda|池田 Hashimoto|桥本
Yamashita|山下 Ishikawa|石川 Nakajima|中岛 Maeda|前田 Fujita|藤田 Ogawa|小川 Goto|后藤 Okada|冈田
Hasegawa|长谷川 Murakami|村上 Kondo|近藤 Ishii|石井 Saito|齐藤 Sakamoto|坂本 Endo|远藤 Aoki|青木
Fujii|藤井 Nishimura|西村 Fukuda|福田 Ota|太田 Miura|三浦 Fujiwara|藤原 Okamoto|冈本 Matsuda|松田
Nakagawa|中川 Nakano|中野 Harada|原田 Ono|小野 Tamura|田村 Takeuchi|竹内 Kaneko|金子 Wada|和田
`);

const JPN_GIVEN = parseTokens(`
Haruto|阳翔 Ren|莲 Yuto|悠斗 Sota|飒太 Minato|凑 Riku|陆 Haruki|春树 Kaito|海斗
Daiki|大辉 Shota|翔太 Takumi|拓海 Yuma|悠真 Ryota|凉太 Kazuki|一辉 Naoki|直树 Kento|健斗
Tsubasa|翼 Sora|空 Asahi|朝日 Hinata|日向 Itsuki|树 Yamato|大和 Hayato|隼人 Renji|莲司
Kohei|康平 Yusuke|悠介 Keisuke|圭介 Daisuke|大辅 Ryosuke|凉介 Shunsuke|俊辅 Kosuke|康介 Masato|雅人
Takahiro|贵弘 Kenji|健二 Shinji|慎二 Yuji|雄二 Koji|浩二 Tatsuya|达也 Kazuya|和也 Naoya|直也
Tomoya|智也 Shinya|真也 Ryo|凉 Sho|翔 Ken|健 Jun|纯 Kei|圭 Rei|怜
`);

const JPN_PLACE_PRE = parseTokens(`
Aoba|青叶 Sakura|樱 Asahi|旭日 Kaze|风 Shirakawa|白川 Hoshi|星 Midori|绿 Kuro|黑
Akatsuki|晓 Minato|港 Fuji|富士 Takane|高岭 Wakaba|若叶 Shio|潮 Aoi|葵 Yamato|大和
`);

const JPN_PLACE_SUF = parseTokens(`
gawa|川 hama|滨 yama|山 mori|森 no|野 shima|岛 oka|冈 saka|坂
ura|浦 zaki|崎 hara|原 tsu|津 ta|田 kawa|川 cho|町 dai|台
`);

const JPN_CLUB_SUF = parseTokens(`
FC|FC United|联 S.C.|SC Ventus|疾风 Solare|太阳 Alba|黎明 Stella|星辰 Viento|海风 Bell|钟声 Verdy|翠绿
`);

const JPN_PALETTES: Array<[string, string]> = [
  ['#2563EB', '#F8FAFC'], ['#DC2626', '#0F172A'], ['#FACC15', '#1E3A8A'],
  ['#059669', '#F8FAFC'], ['#EA580C', '#F8FAFC'], ['#7C3AED', '#F8FAFC'],
];

// ==================== 统一导出与路由 ====================

export const TIER1_CUSTOM_DESCRIPTORS: RegionDescriptor[] = [
  ENG_DESCRIPTOR,
  ESP_DESCRIPTOR,
  GER_DESCRIPTOR,
  BRA_DESCRIPTOR,
  JPN_DESCRIPTOR,
];

export function getTier1NamePool(regionId: string): { surnames: BilingualToken[]; givenNames: BilingualToken[]; order: 'family_first' | 'given_first'; sep: { zh: string; en: string } } | null {
  switch (regionId) {
    case 'ENG': return { surnames: ENG_SURNAMES, givenNames: ENG_GIVEN, order: 'given_first', sep: { zh: '·', en: ' ' } };
    case 'ESP': return { surnames: ESP_SURNAMES, givenNames: ESP_GIVEN, order: 'given_first', sep: { zh: '·', en: ' ' } };
    case 'GER': return { surnames: GER_SURNAMES, givenNames: GER_GIVEN, order: 'given_first', sep: { zh: '·', en: ' ' } };
    case 'BRA': return { surnames: BRA_SURNAMES, givenNames: BRA_GIVEN, order: 'given_first', sep: { zh: '·', en: ' ' } };
    case 'JPN': return { surnames: JPN_SURNAMES, givenNames: JPN_GIVEN, order: 'family_first', sep: { zh: '', en: ' ' } };
    default: return null;
  }
}

export function generateTier1CustomPlayerName(regionId: string, usedNames?: Set<string>): GeneratedBilingualName {
  for (let attempt = 0; attempt < 25; attempt++) {
    let zh = '';
    let en = '';

    if (regionId === 'ENG') {
      const g = pick(ENG_GIVEN);
      const s = pick(ENG_SURNAMES);
      zh = `${g.zh}·${s.zh}`;
      en = `${g.en} ${s.en}`;
    } else if (regionId === 'ESP') {
      const g = pick(ESP_GIVEN);
      const s1 = pick(ESP_SURNAMES);
      // 西班牙特色：约 32% 概率带双姓（英文显示双姓，中文保持简洁名·主姓）
      if (Math.random() < 0.32) {
        let s2 = pick(ESP_SURNAMES);
        if (s2.en === s1.en) s2 = pick(ESP_SURNAMES);
        zh = `${g.zh}·${s1.zh}`;
        en = `${g.en} ${s1.en} ${s2.en}`;
      } else {
        zh = `${g.zh}·${s1.zh}`;
        en = `${g.en} ${s1.en}`;
      }
    } else if (regionId === 'GER') {
      const g = pick(GER_GIVEN);
      const s = pick(GER_SURNAMES);
      zh = `${g.zh}·${s.zh}`;
      en = `${g.en} ${s.en}`;
    } else if (regionId === 'BRA') {
      // 巴西特色：约 28% 概率使用爱称/单名球星习惯（如 Lucasinho / Pedrinho）
      if (Math.random() < 0.28) {
        const nick = pick(BRA_NICKNAMES);
        zh = nick.zh;
        en = nick.en;
      } else {
        const g = pick(BRA_GIVEN);
        const s = pick(BRA_SURNAMES);
        zh = `${g.zh}·${s.zh}`;
        en = `${g.en} ${s.en}`;
      }
    } else {
      // JPN
      const s = pick(JPN_SURNAMES);
      const g = pick(JPN_GIVEN);
      zh = `${s.zh}${g.zh}`;
      en = `${s.en} ${g.en}`;
    }

    if (isBlacklistedPlayerName(zh, en)) continue;
    if (!usedNames || (!usedNames.has(zh) && !usedNames.has(en))) {
      usedNames?.add(zh);
      usedNames?.add(en);
      return { zh, en };
    }
  }
  return { zh: '卢卡斯·席尔瓦', en: 'Lucas Silva' };
}

export function generateTier1CustomClubIdentity(regionId: string, usedNames?: Set<string>): GeneratedClubIdentity {
  for (let attempt = 0; attempt < 40; attempt++) {
    let zh = '';
    let en = '';
    let placeZh = '';
    let placeEn = '';
    let palettes = ENG_PALETTES;

    if (regionId === 'ENG') {
      const pre = pick(ENG_PLACE_PRE);
      const suf = pick(ENG_PLACE_SUF);
      const clubSuf = pick(ENG_CLUB_SUF);
      placeEn = `${pre.en}${suf.en}`;
      placeZh = `${pre.zh}${suf.zh}`;
      en = `${placeEn} ${clubSuf.en}`;
      zh = `${placeZh}${clubSuf.zh}`;
      palettes = ENG_PALETTES;
    } else if (regionId === 'ESP') {
      const pre = pick(ESP_PLACE_PRE);
      const suf = pick(ESP_PLACE_SUF);
      placeEn = `${pre.en}${suf.en}`;
      placeZh = `${pre.zh}${suf.zh}`;
      const r = Math.random();
      if (r < 0.22) {
        en = `Real ${placeEn} CF`;
        zh = `皇家${placeZh}CF`;
      } else if (r < 0.44) {
        en = `Deportivo ${placeEn}`;
        zh = `${placeZh}体育`;
      } else if (r < 0.64) {
        en = `Atlético ${placeEn}`;
        zh = `${placeZh}竞技`;
      } else if (r < 0.82) {
        en = `UD ${placeEn}`;
        zh = `${placeZh}UD`;
      } else {
        en = `${placeEn} CF`;
        zh = `${placeZh}CF`;
      }
      palettes = ESP_PALETTES;
    } else if (regionId === 'GER') {
      const pre = pick(GER_PLACE_PRE);
      const suf = pick(GER_PLACE_SUF);
      placeEn = `${pre.en}${suf.en}`;
      placeZh = `${pre.zh}${suf.zh}`;
      const prefix = pick(GER_PREFIXES);
      const withYear = Math.random() < 0.42;
      const year = withYear ? ` ${pick(GER_YEARS)}` : '';
      en = `${prefix} ${placeEn}${year}`;
      zh = withYear ? `${placeZh}${year.trim()}` : `${placeZh}${prefix === 'Eintracht' ? '法兰克' : prefix === 'Borussia' ? '普鲁士' : prefix}`;
      if (prefix === 'Eintracht') zh = `${placeZh}联`;
      if (prefix === 'Borussia') zh = `${placeZh}黑黄`;
      palettes = GER_PALETTES;
    } else if (regionId === 'BRA') {
      const pre = pick(BRA_PLACE_PRE);
      const suf = pick(BRA_PLACE_SUF);
      placeEn = `${pre.en}${suf.en}`;
      placeZh = `${pre.zh}${suf.zh}`;
      const r = Math.random();
      if (r < 0.26) {
        en = `EC ${placeEn}`;
        zh = `${placeZh}EC`;
      } else if (r < 0.48) {
        en = `Grêmio ${placeEn}`;
        zh = `${placeZh}格雷米奥`;
      } else if (r < 0.70) {
        en = `Atlético ${placeEn}`;
        zh = `${placeZh}竞技`;
      } else if (r < 0.86) {
        en = `CR ${placeEn}`;
        zh = `${placeZh}CR`;
      } else {
        en = `${placeEn} FC`;
        zh = `${placeZh}FC`;
      }
      palettes = BRA_PALETTES;
    } else {
      // JPN
      const pre = pick(JPN_PLACE_PRE);
      const suf = pick(JPN_PLACE_SUF);
      const clubSuf = pick(JPN_CLUB_SUF);
      placeEn = `${pre.en}${suf.en}`;
      placeZh = `${pre.zh}${suf.zh}`;
      en = `${placeEn} ${clubSuf.en}`;
      zh = `${placeZh}${clubSuf.zh}`;
      palettes = JPN_PALETTES;
    }

    if (isBlacklistedClubName(zh, en)) continue;
    if (!usedNames || (!usedNames.has(zh) && !usedNames.has(en))) {
      usedNames?.add(zh);
      usedNames?.add(en);
      const [primaryColor, secondaryColor] = pick(palettes);
      return {
        name: { zh, en },
        shortName: {
          zh: makeChineseShortName(placeZh, zh),
          en: makeEnglishShortCode(placeEn, en),
        },
        primaryColor,
        secondaryColor,
      };
    }
  }
  return {
    name: { zh: '橡桥流浪者', en: 'Oakbridge Rovers' },
    shortName: { zh: '橡桥', en: 'OAK' },
    primaryColor: '#DC2626',
    secondaryColor: '#F8FAFC',
  };
}
