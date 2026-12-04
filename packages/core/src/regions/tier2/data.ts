/**
 * 二档（Tier 2 · 通用词根构词引擎）24 个主流足球国家/地区词库
 * FRA, ITA, ARG, POR, NED, BEL, KOR, MEX, USA, SCO, TUR, SAU,
 * MAR, COL, URU, CRO, POL, SWE, DEN, SUI, AUT, AUS, NGA, EGY
 */

import { BilingualToken, ClubAffixToken, RegionGroup, RootMorphRegionData } from '../types';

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

function parseAffixes(raw: string): ClubAffixToken[] {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(item => {
      const [en, zh, pos] = item.split('|');
      return {
        en: en.replace(/_/g, ' '),
        zh: (zh || en).replace(/_/g, ' '),
        position: pos === 'pre' ? 'prefix' : 'suffix',
      };
    });
}

interface CompactTier2Spec {
  id: string;
  zh: string;
  en: string;
  group: RegionGroup;
  order?: 'family_first' | 'given_first';
  sepZh?: string;
  surnames: string;
  givenNames: string;
  placePre: string;
  placeSuf: string;
  affixes: string;
  palettes?: Array<[string, string]>;
}

const SPECS: CompactTier2Spec[] = [
  {
    id: 'FRA', zh: '法国', en: 'France', group: 'europe',
    surnames: 'Martin|马丁 Bernard|贝尔纳 Thomas|托马斯 Petit|佩蒂特 Robert|罗贝尔 Richard|里沙尔 Durand|杜兰德 Dubois|杜布瓦 Moreau|莫罗 Laurent|洛朗 Simon|西蒙 Michel|米歇尔 Lefèvre|勒费弗尔 Leroy|勒鲁瓦 Roux|鲁 David|大卫 Bertrand|贝特朗 Morel|莫雷尔 Fournier|富尼耶 Girard|吉拉尔 Bonnet|博内 Dupont|杜邦 Lambert|朗贝尔 Fontaine|方丹',
    givenNames: 'Lucas|卢卡斯 Hugo|雨果 Léo|莱奥 Gabriel|加布里埃尔 Raphaël|拉斐尔 Arthur|阿图尔 Louis|路易 Jules|儒勒 Adam|亚当 Maël|马埃尔 Paul|保罗 Nathan|内森 Théo|泰奥 Ethan|伊桑 Enzo|恩佐 Clément|克莱芒 Antoine|安托万 Romain|罗曼 Maxime|马克西姆 Baptiste|巴蒂斯特 Adrien|阿德里安 Julien|朱利安 Mathis|马蒂斯 Nolan|诺兰',
    placePre: 'Mont|蒙 Val|瓦尔 Beau|博 Saint|圣 Roche|罗什 Claire|克莱尔 Haut|奥 Bel|贝尔 Ville|维尔 Pont|蓬',
    placeSuf: 'clair|克莱尔 fort|福尔 ville|维尔 mont|蒙 lac|拉克 port|港 bois|布瓦 val|瓦尔 court|库尔 mer|梅尔',
    affixes: 'FC|FC|suf Olympique|奥林匹克|pre AS|AS|pre RC|RC|pre Stade|体育场|pre SC|SC|suf',
    palettes: [['#2563EB', '#F8FAFC'], ['#DC2626', '#F8FAFC'], ['#0F172A', '#FACC15']],
  },
  {
    id: 'ITA', zh: '意大利', en: 'Italy', group: 'europe',
    surnames: 'Rossi|罗西 Russo|鲁索 Ferrari|法拉利 Esposito|埃斯波西托 Bianchi|比安奇 Romano|罗马诺 Colombo|科隆博 Ricci|里奇 Marino|马里诺 Greco|格雷科 Bruno|布鲁诺 Gallo|加洛 Conti|孔蒂 De_Luca|德卢卡 Mancini|曼奇尼 Costa|科斯塔 Giordano|焦尔达诺 Rizzo|里佐 Lombardi|隆巴尔迪 Moretti|莫雷蒂 Barbieri|巴尔比耶里 Fontana|丰塔纳 Santoro|桑托罗 Mariani|马里亚尼',
    givenNames: 'Leonardo|莱昂纳多 Francesco|弗朗切斯科 Alessandro|亚历山德罗 Lorenzo|洛伦佐 Mattia|马蒂亚 Andrea|安德烈亚 Gabriele|加布里埃莱 Riccardo|里卡多 Tommaso|托马索 Edoardo|爱德华多 Matteo|马特奥 Federico|费德里科 Marco|马可 Davide|达维德 Luca|卢卡 Simone|西蒙尼 Filippo|菲利波 Niccolò|尼科洛 Giacomo|贾科莫 Pietro|彼得罗 Cristian|克里斯蒂安 Samuele|萨穆埃莱 Alessio|阿莱西奥 Stefano|斯特凡诺',
    placePre: 'Monte|蒙特 Castel|卡斯特尔 Valle|瓦莱 Porto|波尔图 Villa|维拉 San|圣 Rocca|罗卡 Campo|坎波 Torre|托雷 Alto|阿尔托',
    placeSuf: 'chiaro|基亚罗 verde|维德 mare|马雷 nero|内罗 bianco|比安科 forte|福特 lido|利多 sol|索尔 nova|诺瓦 colle|科莱',
    affixes: 'AC|AC|pre AS|AS|pre Calcio|足球|suf FC|FC|suf US|US|pre Virtus|维图斯|pre',
    palettes: [['#2563EB', '#F8FAFC'], ['#DC2626', '#0F172A'], ['#0F172A', '#F8FAFC']],
  },
  {
    id: 'ARG', zh: '阿根廷', en: 'Argentina', group: 'americas',
    surnames: 'González|冈萨雷斯 Rodríguez|罗德里格斯 Gómez|戈麦斯 Fernández|费尔南德斯 López|洛佩斯 Díaz|迪亚斯 Martínez|马丁内斯 Pérez|佩雷斯 Romero|罗梅罗 Sánchez|桑切斯 Sosa|索萨 Torres|托雷斯 Álvarez|阿尔瓦雷斯 Ruiz|鲁伊斯 Ramírez|拉米雷斯 Flores|弗洛雷斯 Acosta|阿科斯塔 Benítez|贝尼特斯 Medina|梅迪纳 Suárez|苏亚雷斯 Herrera|埃雷拉 Aguirre|阿吉雷 Pereyra|佩雷拉 Molina|莫利纳',
    givenNames: 'Mateo|马特奥 Bautista|包蒂斯塔 Benjamín|本哈明 Thiago|蒂亚戈 Valentín|瓦伦丁 Lautaro|劳塔罗 Joaquín|华金 Julián|胡利安 Santiago|圣地亚哥 Franco|弗兰科 Nicolás|尼古拉斯 Tomás|托马斯 Facundo|法昆多 Ezequiel|埃泽奎尔 Ramiro|拉米罗 Gonzalo|贡萨洛 Agustín|阿古斯丁 Ignacio|伊格纳西奥 Lucas|卢卡斯 Enzo|恩佐 Matías|马蒂亚斯 Rodrigo|罗德里戈 Nahuel|纳韦尔 Marcos|马科斯',
    placePre: 'Sol|索尔 Rio|里奥 San|圣 Villa|维拉 Puerto|普埃尔托 Pampa|潘帕 Sierra|谢拉 Loma|洛马 Costa|科斯塔 Sur|苏尔',
    placeSuf: 'viento|维恩托 plata|普拉塔 azul|阿苏尔 clara|克拉拉 norte|诺特 sur|苏尔 mar|马尔 campo|坎波 cruz|克鲁斯 verde|维德',
    affixes: 'CA|CA|pre Club_Atlético|竞技|pre Racing|竞赛|pre Deportivo|体育|pre FC|FC|suf Juniors|青年|suf',
    palettes: [['#38BDF8', '#F8FAFC'], ['#DC2626', '#F8FAFC'], ['#1E3A8A', '#FACC15']],
  },
  {
    id: 'POR', zh: '葡萄牙', en: 'Portugal', group: 'europe',
    surnames: 'Silva|席尔瓦 Santos|桑托斯 Ferreira|费雷拉 Pereira|佩雷拉 Oliveira|奥利维拉 Costa|科斯塔 Rodrigues|罗德里格斯 Martins|马丁斯 Jesus|热苏斯 Sousa|索萨 Fernandes|费尔南德斯 Gonçalves|贡萨尔维斯 Gomes|戈麦斯 Lopes|洛佩斯 Marques|马奎斯 Alves|阿尔维斯 Almeida|阿尔梅达 Ribeiro|里贝罗 Pinto|平托 Carvalho|卡瓦略 Teixeira|特谢拉 Moreira|莫雷拉 Correia|科雷亚 Mendes|门德斯',
    givenNames: 'João|若昂 Francisco|弗朗西斯科 Santiago|圣地亚哥 Afonso|阿方索 Duarte|杜阿尔特 Tomás|托马斯 Martim|马丁 Rodrigo|罗德里戈 Lourenço|洛伦索 Gabriel|加布里埃尔 Miguel|米格尔 Lucas|卢卡斯 Pedro|佩德罗 Gonçalo|贡萨洛 Diogo|迪奥戈 Tiago|蒂亚戈 Rafael|拉斐尔 Bernardo|贝尔纳多 Guilherme|吉列尔梅 Vasco|瓦斯科 André|安德烈 Nuno|努诺 Bruno|布鲁诺 Rúben|鲁本',
    placePre: 'Porto|波尔图 Vila|维拉 Monte|蒙特 Rio|里奥 Costa|科斯塔 Praia|普拉亚 Serra|塞拉 Quinta|金塔 Torre|托雷 Mar|马尔',
    placeSuf: 'mar|马尔 nova|诺瓦 real|雷亚尔 verde|维德 claro|克拉罗 forte|福特 sul|苏尔 dourado|多拉多 alto|阿尔托 branco|布兰科',
    affixes: 'SC|SC|pre FC|FC|pre Sporting|体育|pre Vitória|胜利|pre CF|CF|suf Atlético|竞技|pre',
    palettes: [['#DC2626', '#15803D'], ['#2563EB', '#F8FAFC'], ['#15803D', '#F8FAFC']],
  },
  {
    id: 'NED', zh: '荷兰', en: 'Netherlands', group: 'europe',
    surnames: 'De_Jong|德容 Jansen|扬森 De_Vries|德弗里斯 Van_den_Berg|范登贝赫 Van_Dijk|范戴克 Bakker|巴克尔 Janssen|扬森 Visser|菲瑟尔 Smit|斯密特 Meijer|迈尔 De_Boer|德波尔 Mulder|穆尔德 De_Groot|德格罗特 Bos|博斯 Vos|福斯 Peters|彼得斯 Hendriks|亨德里克斯 Van_Leeuwen|范莱文 Dekker|德克尔 Brouwer|布劳沃尔 De_Wit|德维特 Dijkstra|戴克斯特拉 Smits|斯密茨 De_Graaf|德格拉夫',
    givenNames: 'Noah|诺亚 Sem|塞姆 Lucas|卢卡斯 Liam|利亚姆 Daan|丹 Milan|米兰 Levi|莱维 Finn|芬恩 Luuk|卢克 Bram|布拉姆 Mees|梅斯 Thijs|泰斯 Jesse|杰西 Stijn|斯泰因 Lars|拉尔斯 Ruben|鲁本 Sven|斯文 Tim|蒂姆 Joost|约斯特 Bas|巴斯 Koen|科恩 Jurrien|尤里恩 Teun|特恩 Cody|科迪',
    placePre: 'Noord|诺德 Zuid|叙德 Oost|奥斯特 West|韦斯特 Nieuw|尼乌 Oud|奥德 Groen|格伦 Zwart|茨瓦特 Dijk|戴克 Water|瓦特',
    placeSuf: 'dam|丹 burg|堡 veld|费尔德 haven|哈芬 dijk|戴克 stad|斯塔德 bos|博斯 berg|贝格 meer|梅尔 hout|豪特',
    affixes: 'FC|FC|pre SC|SC|pre VV|VV|pre SV|SV|pre AZ|AZ|pre NEC|NEC|pre',
    palettes: [['#EA580C', '#F8FAFC'], ['#DC2626', '#F8FAFC'], ['#2563EB', '#F8FAFC']],
  },
  {
    id: 'BEL', zh: '比利时', en: 'Belgium', group: 'europe',
    surnames: 'Peeters|彼得斯 Janssens|扬森斯 Maes|马斯 Jacobs|雅各布斯 Mertens|默滕斯 Willems|威廉斯 Claes|克拉斯 Goossens|戈森斯 Wouters|沃特斯 De_Smet|德斯梅特 Vermeulen|费尔梅伦 Pauwels|保韦尔斯 Dubois|杜布瓦 Lambert|朗贝尔 Dupont|杜邦 Martin|马丁 Simon|西蒙 Laurent|洛朗 Bogaert|博加特 Hendrickx|亨德里克斯 Stevens|斯蒂文斯 Verhoeven|费尔霍芬 De_Vos|德沃斯 Van_Damme|范达姆',
    givenNames: 'Arthur|阿图尔 Noah|诺亚 Louis|路易 Liam|利亚姆 Jules|儒勒 Lucas|卢卡斯 Victor|维克托 Mathis|马蒂斯 Finn|芬恩 Leon|莱昂 Kobe|科比 Seppe|塞佩 Mats|马茨 Thibaut|蒂博 Youri|尤里 Leandro|莱安德罗 Amadou|阿马杜 Axel|阿克塞尔 Thomas|托马斯 Yannick|扬尼克 Charles|夏尔 Loïs|洛伊斯 Jérémy|热雷米 Dries|德里斯',
    placePre: 'Sint|圣 Oost|奥斯特 West|韦斯特 Hoog|霍赫 Kort|科特 Oud|奥德 Nieuw|尼乌 Val|瓦尔 Mont|蒙 Brug|布吕',
    placeSuf: 'kerk|克尔克 berg|贝格 dal|达尔 stad|斯塔德 velde|费尔德 hof|霍夫 brug|布吕 port|港 lo|洛 mont|蒙',
    affixes: 'KV|KV|pre KRC|KRC|pre Royal|皇家|pre Union|联合|pre FC|FC|suf SC|SC|suf',
    palettes: [['#DC2626', '#FACC15'], ['#2563EB', '#0F172A'], ['#7C3AED', '#F8FAFC']],
  },
  {
    id: 'KOR', zh: '韩国', en: 'South Korea', group: 'asia_africa', order: 'family_first', sepZh: '',
    surnames: 'Kim|金 Lee|李 Park|朴 Choi|崔 Jung|郑 Kang|姜 Cho|赵 Yoon|尹 Jang|张 Lim|林 Han|韩 Oh|吴 Seo|徐 Shin|申 Kwon|权 Hwang|黄 Ahn|安 Song|宋 Jeon|全 Hong|洪 Yoo|柳 Ko|高 Moon|文 Yang|梁',
    givenNames: 'Min-jun|敏俊 Seo-jun|书俊 Do-yun|度润 Ye-jun|艺俊 Si-woo|时宇 Ha-jun|河俊 Ju-won|柱元 Ji-ho|志浩 Jun-seo|俊书 Gun-woo|建宇 Hyun-woo|贤宇 Ji-hoon|志勋 Woo-jin|宇镇 Min-seo|敏书 Tae-yang|太阳 Seung-ho|承浩 Jae-sung|在成 Hee-chan|喜灿 Kang-in|刚仁 Min-jae|敏载 In-beom|仁范 Young-gwon|英权 Jin-su|珍洙 Hyun-jun|贤俊',
    placePre: 'Cheong|青 Baek|白 Han|汉 Hae|海 San|山 Dong|东 Seo|西 Nam|南 Buk|北 Byeol|星',
    placeSuf: 'ju|州 san|山 won|原 cheon|川 po|浦 rim|林 gwang|光 gang|江 an|安 seong|城',
    affixes: 'FC|FC|suf United|联|suf Hyundai|现代|suf City|城|suf Dragons|龙|suf Citizens|市民|suf',
    palettes: [['#DC2626', '#2563EB'], ['#15803D', '#F8FAFC'], ['#2563EB', '#FACC15']],
  },
  {
    id: 'MEX', zh: '墨西哥', en: 'Mexico', group: 'americas',
    surnames: 'Hernández|埃尔南德斯 García|加西亚 Martínez|马丁内斯 López|洛佩斯 González|冈萨雷斯 Pérez|佩雷斯 Rodríguez|罗德里格斯 Sánchez|桑切斯 Ramírez|拉米雷斯 Cruz|克鲁斯 Flores|弗洛雷斯 Gómez|戈麦斯 Morales|莫拉莱斯 Vázquez|巴斯克斯 Reyes|雷耶斯 Jiménez|希门尼斯 Torres|托雷斯 Díaz|迪亚斯 Gutiérrez|古铁雷斯 Ruiz|鲁伊斯 Mendoza|门多萨 Aguilar|阿吉拉尔 Ortiz|奥尔蒂斯 Castillo|卡斯蒂略',
    givenNames: 'Santiago|圣地亚哥 Mateo|马特奥 Sebastián|塞巴斯蒂安 Leonardo|莱昂纳多 Matías|马蒂亚斯 Emiliano|埃米利亚诺 Diego|迭戈 Daniel|丹尼尔 Miguel|米格尔 Alejandro|亚历杭德罗 Carlos|卡洛斯 Luis|路易斯 Jesús|赫苏斯 Javier|哈维尔 Raúl|劳尔 César|塞萨尔 Jorge|豪尔赫 Andrés|安德烈斯 Edson|埃德森 Hirving|伊尔文 Guillermo|吉列尔莫 Alexis|阿莱克西斯 Roberto|罗伯托 Fernando|费尔南多',
    placePre: 'Sol|索尔 Valle|瓦莱 Sierra|谢拉 Costa|科斯塔 Monte|蒙特 Rio|里奥 Nueva|新 San|圣 Santa|圣塔 Alto|阿尔托',
    placeSuf: 'dorado|多拉多 verde|维德 clara|克拉拉 azul|阿苏尔 norte|诺特 sur|苏尔 mar|马尔 real|雷亚尔 loma|洛马 piedra|皮埃德拉',
    affixes: 'CF|CF|suf Club|俱乐部|pre Atlético|竞技|pre Deportivo|体育|pre FC|FC|suf Tigres|虎|suf',
    palettes: [['#15803D', '#DC2626'], ['#FACC15', '#1E3A8A'], ['#DC2626', '#F8FAFC']],
  },
  {
    id: 'USA', zh: '美国', en: 'United States', group: 'americas',
    surnames: 'Smith|史密斯 Johnson|约翰逊 Williams|威廉姆斯 Brown|布朗 Jones|琼斯 Miller|米勒 Davis|戴维斯 Wilson|威尔逊 Anderson|安德森 Taylor|泰勒 Thomas|托马斯 Moore|摩尔 Jackson|杰克逊 Martin|马丁 Lee|李 Thompson|汤普森 White|怀特 Harris|哈里斯 Clark|克拉克 Lewis|刘易斯 Robinson|罗宾逊 Walker|沃克 Young|杨 Allen|艾伦',
    givenNames: 'Liam|利亚姆 Noah|诺亚 Oliver|奥利弗 Elijah|以利亚 James|詹姆斯 William|威廉 Benjamin|本杰明 Lucas|卢卡斯 Henry|亨利 Theodore|西奥多 Jack|杰克 Levi|莱维 Alexander|亚历山大 Jackson|杰克逊 Mateo|马特奥 Daniel|丹尼尔 Michael|迈克尔 Mason|梅森 Ethan|伊桑 Logan|洛根 Christian|克里斯蒂安 Weston|韦斯顿 Tyler|泰勒 Gio|吉奥',
    placePre: 'Bay|海湾 Pine|松 Ridge|岭 Cedar|雪松 Silver|银 Harbor|港 Crest|峰 Lake|湖 Sun|阳 Metro|都会',
    placeSuf: 'view|景 port|港 side|畔 creek|溪 field|菲尔德 ton|顿 ville|维尔 ford|福德 city|城 coast|岸',
    affixes: 'FC|FC|suf SC|SC|suf United|联|suf City|城|suf Athletic|竞技|suf Sporting|体育|pre',
    palettes: [['#1E3A8A', '#DC2626'], ['#059669', '#F8FAFC'], ['#0F172A', '#FACC15']],
  },
  {
    id: 'SCO', zh: '苏格兰', en: 'Scotland', group: 'europe',
    surnames: 'Smith|史密斯 Brown|布朗 Wilson|威尔逊 Robertson|罗伯逊 Thomson|汤姆森 Campbell|坎贝尔 Stewart|斯图尔特 Anderson|安德森 Scott|斯科特 Murray|默里 MacDonald|麦克唐纳 Reid|里德 Taylor|泰勒 Clark|克拉克 Ross|罗斯 Young|杨 Mitchell|米切尔 Watson|沃森 Paterson|帕特森 Morrison|莫里森 Fraser|弗雷泽 McGregor|麦格雷戈 McGinn|麦金 McTominay|麦克托米奈',
    givenNames: 'Jack|杰克 Noah|诺亚 Leo|利奥 Harris|哈里斯 Rory|罗里 Finlay|芬莱 Lewis|刘易斯 Callum|卡勒姆 Archie|阿奇 Charlie|查理 James|詹姆斯 Oliver|奥利弗 Brodie|布罗迪 Cameron|卡梅隆 Liam|利亚姆 Kieran|基兰 Andy|安迪 Scott|斯科特 John|约翰 Ryan|瑞安 Craig|克雷格 Fraser|弗雷泽 Gavin|加文 Duncan|邓肯',
    placePre: 'Glen|格伦 Loch|洛赫 Strath|斯特拉斯 Aber|阿伯 Inver|因弗 Kil|基尔 Dun|邓 Craig|克雷格 Ben|本 Forth|福斯',
    placeSuf: 'more|莫尔 burn|伯恩 kirk|柯克 mouth|茅斯 haven|港湾 don|顿 bridge|桥 field|菲尔德 bank|班克 gate|盖特',
    affixes: 'FC|FC|suf Thistle|蓟花|suf Hearts|之心|suf Rovers|流浪者|suf Athletic|竞技|suf United|联|suf',
    palettes: [['#1E3A8A', '#F8FAFC'], ['#15803D', '#F8FAFC'], ['#7C2D12', '#F8FAFC']],
  },
  {
    id: 'TUR', zh: '土耳其', en: 'Turkey', group: 'europe',
    surnames: 'Yılmaz|耶尔马兹 Kaya|卡亚 Demir|德米尔 Çelik|切利克 Şahin|沙欣 Yıldız|耶尔德兹 Yıldırım|耶尔德勒姆 Öztürk|厄兹图尔克 Aydın|艾登 Özdemir|厄兹德米尔 Arslan|阿尔斯兰 Doğan|多安 Kılıç|克勒奇 Aslan|阿斯兰 Çetin|切廷 Kara|卡拉 Koç|科奇 Kurt|库尔特 Özkan|厄兹坎 Şimşek|希姆谢克 Polat|波拉特 Korkmaz|科尔克马兹 Çakır|恰克尔 Erdoğan|埃尔多安',
    givenNames: 'Yusuf|优素福 Alparslan|阿尔帕斯兰 Miraç|米拉奇 Ömer|奥马尔 Eymen|埃门 Göktuğ|格克图 Arda|阿尔达 Kerem|凯雷姆 Hakan|哈坎 Orkun|奥尔昆 Merih|梅里赫 Çağlar|恰拉尔 Ferdi|费尔迪 Barış|巴勒什 Yunus|尤努斯 Cengiz|坚吉兹 Emre|埃姆雷 Burak|布拉克 Mehmet|穆罕默德 Mustafa|穆斯塔法 Ahmet|艾哈迈德 Ali|阿里 Hasan|哈桑 Can|詹',
    placePre: 'Anadolu|安纳托利亚 Karadeniz|黑海 Ege|爱琴 Altın|金 Yıldız|星 Demir|铁 Boğaz|海峡 Güneş|太阳 Yeşil|绿 Kızıl|红',
    placeSuf: 'kent|肯特 hisar|希萨尔 ova|奥瓦 tepe|特佩 yaka|亚卡 kale|卡莱 dere|德雷 liman|港 dağ|山 şehir|城',
    affixes: 'SK|SK|suf Spor|体育|suf FK|FK|suf Gençlik|青年|suf Gücü|力量|suf Birlik|联合|suf',
    palettes: [['#DC2626', '#FACC15'], ['#1E3A8A', '#FACC15'], ['#0F172A', '#F8FAFC']],
  },
  {
    id: 'SAU', zh: '沙特', en: 'Saudi Arabia', group: 'asia_africa',
    surnames: 'Al-Qahtani|卡赫塔尼 Al-Harbi|哈尔比 Al-Otaibi|奥泰比 Al-Ghamdi|加姆迪 Al-Zahrani|扎赫拉尼 Al-Dosari|多萨里 Al-Shahrani|沙赫拉尼 Al-Shehri|谢赫里 Al-Mutairi|穆泰里 Al-Anazi|阿纳齐 Al-Subaie|苏拜伊 Al-Maliki|马利基 Al-Buraikan|布赖坎 Al-Faraj|法拉杰 Al-Owais|奥韦斯 Al-Bulaihi|布莱希 Al-Tambakti|坦巴克提 Al-Khaibari|海巴里 Al-Najei|纳吉 Al-Abed|阿比德',
    givenNames: 'Mohammed|穆罕默德 Abdullah|阿卜杜拉 Fahad|法赫德 Salman|萨勒曼 Khalid|哈立德 Abdulaziz|阿卜杜勒阿齐兹 Saud|沙特 Faisal|费萨尔 Salem|萨勒姆 Yasser|亚西尔 Nawaf|纳瓦夫 Nasser|纳赛尔 Sultan|苏丹 Tariq|塔里克 Omar|奥马尔 Ali|阿里 Hassan|哈桑 Saleh|萨利赫 Majed|马吉德 Sami|萨米',
    placePre: 'Al-Noor|努尔 Al-Fajr|晨光 Al-Majd|荣耀 Al-Saqr|雄鹰 Al-Qasr|宫殿 Al-Bahr|海湾 Al-Rimal|沙丘 Al-Waha|绿洲 Al-Amal|希望 Al-Shams|太阳',
    placeSuf: 'iyah|亚 ah|阿 an|安 in|因 at|阿特 on|昂',
    affixes: 'SC|SC|suf FC|FC|suf Club|俱乐部|suf United|联|suf',
    palettes: [['#15803D', '#F8FAFC'], ['#2563EB', '#F8FAFC'], ['#FACC15', '#0F172A']],
  },
  {
    id: 'MAR', zh: '摩洛哥', en: 'Morocco', group: 'asia_africa',
    surnames: 'El_Amrani|阿姆拉尼 Bennani|本纳尼 El_Idrissi|伊德里西 Tazi|塔齐 Berrada|贝拉达 Chraibi|什莱比 Filali|菲拉利 Alaoui|阿拉维 Mansouri|曼苏里 Hassani|哈萨尼 Ziyech|齐耶什 Hakimi|哈基米 Amrabat|阿姆拉巴特 En-Nesyri|恩内斯里 Ounahi|欧纳希 Mazraoui|马兹拉维 Aguerd|阿格尔德 Saïss|赛斯 Boufal|布法尔 Bounou|布努',
    givenNames: 'Youssef|优素福 Adam|亚当 Rayan|拉扬 Mehdi|迈赫迪 Amine|阿明 Omar|奥马尔 Hamza|哈姆扎 Anas|阿纳斯 Achraf|阿什拉夫 Sofyan|索菲扬 Hakim|哈基姆 Noussair|努赛尔 Azzedine|阿泽丁 Bilal|比拉尔 Zakaria|扎卡里亚 Brahim|布拉欣 Ilyas|伊利亚斯 Walid|瓦利德 Karim|卡里姆 Tariq|塔里克',
    placePre: 'Atlas|阿特拉斯 Sahara|撒哈拉 Rif|里夫 Souss|苏斯 Draa|德拉 Tensift|坦西夫特 Gharb|加尔布 Tadla|塔德拉 Chaouia|沙维亚 Ziz|齐兹',
    placeSuf: 'ia|亚 an|安 ar|阿尔 es|埃斯 out|乌特',
    affixes: 'AC|AC|suf SC|SC|suf Sporting|体育|pre Olympic|奥林匹克|pre Raja|希望|pre Ittihad|联合|pre',
    palettes: [['#DC2626', '#15803D'], ['#15803D', '#F8FAFC'], ['#2563EB', '#F8FAFC']],
  },
  {
    id: 'COL', zh: '哥伦比亚', en: 'Colombia', group: 'americas',
    surnames: 'Rodríguez|罗德里格斯 Martínez|马丁内斯 García|加西亚 Gómez|戈麦斯 López|洛佩斯 González|冈萨雷斯 Hernández|埃尔南德斯 Sánchez|桑切斯 Ramírez|拉米雷斯 Pérez|佩雷斯 Díaz|迪亚斯 Torres|托雷斯 Rojas|罗哈斯 Vargas|巴尔加斯 Moreno|莫雷诺 Jiménez|希门尼斯 Muñoz|穆尼奥斯 Castro|卡斯特罗 Ortiz|奥尔蒂斯 Ospina|奥斯皮纳 Zapata|萨帕塔 Muriel|穆里尔 Quintero|金特罗 Córdoba|科尔多瓦',
    givenNames: 'Mateo|马特奥 Santiago|圣地亚哥 Samuel|萨穆埃尔 Emmanuel|埃马努埃尔 Jerónimo|赫罗尼莫 Nicolás|尼古拉斯 Sebastián|塞巴斯蒂安 Juan|胡安 Luis|路易斯 James|哈梅斯 Carlos|卡洛斯 Andrés|安德烈斯 Camilo|卡米洛 Daniel|丹尼尔 David|大卫 Miguel|米格尔 Alejandro|亚历杭德罗 Duván|杜万 Jhon|约翰 Jefferson|杰弗森',
    placePre: 'Andes|安第斯 Cauca|考卡 Valle|瓦莱 Sierra|谢拉 Costa|科斯塔 Palma|帕尔马 Sol|索尔 Rio|里奥 Campo|坎波 Oro|奥罗',
    placeSuf: 'verde|维德 azul|阿苏尔 clara|克拉拉 norte|诺特 sur|苏尔 mar|马尔 real|雷亚尔 nova|诺瓦',
    affixes: 'Atlético|竞技|pre Deportivo|体育|pre CD|CD|pre FC|FC|suf Independiente|独立|pre',
    palettes: [['#FACC15', '#1E3A8A'], ['#15803D', '#F8FAFC'], ['#DC2626', '#F8FAFC']],
  },
  {
    id: 'URU', zh: '乌拉圭', en: 'Uruguay', group: 'americas',
    surnames: 'Rodríguez|罗德里格斯 González|冈萨雷斯 Martínez|马丁内斯 Fernández|费尔南德斯 Pérez|佩雷斯 Silva|席尔瓦 García|加西亚 López|洛佩斯 Pereira|佩雷拉 Sosa|索萨 Suárez|苏亚雷斯 Cavani|卡瓦尼 Núñez|努涅斯 Valverde|巴尔韦德 Giménez|希门尼斯 Araújo|阿劳霍 Bentancur|本坦库尔 Ugarte|乌加特 De_la_Cruz|德拉克鲁斯 Pellistri|佩利斯特里',
    givenNames: 'Mateo|马特奥 Benjamín|本哈明 Bautista|包蒂斯塔 Joaquín|华金 Santiago|圣地亚哥 Federico|费德里科 Darwin|达尔文 Rodrigo|罗德里戈 Manuel|曼努埃尔 Ronald|罗纳德 José|何塞 Luis|路易斯 Edinson|埃丁森 Nahitan|纳希坦 Facundo|法昆多 Maximiliano|马克西米利亚诺 Nicolás|尼古拉斯 Lucas|卢卡斯 Agustín|阿古斯丁 Diego|迭戈',
    placePre: 'Plata|普拉塔 Cerro|塞罗 Costa|科斯塔 Sol|索尔 Rio|里奥 Paso|帕索 Villa|维拉 Punta|蓬塔',
    placeSuf: 'azul|阿苏尔 sur|苏尔 mar|马尔 verde|维德 claro|克拉罗 grande|格兰德',
    affixes: 'CA|CA|pre Club|俱乐部|pre Nacional|民族|suf Wanderers|流浪者|suf FC|FC|suf',
    palettes: [['#38BDF8', '#0F172A'], ['#FACC15', '#0F172A'], ['#DC2626', '#2563EB']],
  },
  {
    id: 'CRO', zh: '克罗地亚', en: 'Croatia', group: 'europe',
    surnames: 'Horvat|霍瓦特 Kovačević|科瓦切维奇 Babić|巴比奇 Marić|马里奇 Jurić|尤里奇 Novak|诺瓦克 Kovačić|科瓦契奇 Knežević|克内热维奇 Vuković|武科维奇 Marković|马尔科维奇 Petrović|彼得罗维奇 Tomić|托米奇 Pavlović|帕夫洛维奇 Kovač|科瓦奇 Božić|博日奇 Blažević|布拉热维奇 Perišić|佩里西奇 Brozović|布罗佐维奇 Gvardiol|格瓦迪奥尔 Kramarić|克拉马里奇',
    givenNames: 'Luka|卢卡 David|大卫 Jakov|雅各布 Ivan|伊万 Petar|佩塔尔 Matej|马泰 Niko|尼科 Roko|罗科 Marko|马尔科 Filip|菲利普 Josip|约瑟普 Marcelo|马塞洛 Mateo|马特奥 Andrej|安德烈 Bruno|布鲁诺 Dominik|多米尼克 Lovro|洛夫罗 Borna|博尔纳 Mario|马里奥 Ante|安特',
    placePre: 'Jadr|亚得里亚 Slavon|斯拉沃尼亚 Dalma|达尔马提亚 Zagor|扎戈列 Kamen|卡门 Zelen|泽伦 Bijel|比耶尔 Primor|滨海',
    placeSuf: 'grad|格勒 polje|波列 brdo|布尔多 luka|卢卡 gora|戈拉 vac|瓦茨',
    affixes: 'NK|NK|pre HNK|HNK|pre Dinamo|迪纳摩|pre Hajduk|海杜克|pre FC|FC|suf',
    palettes: [['#DC2626', '#F8FAFC'], ['#2563EB', '#F8FAFC'], ['#0F172A', '#DC2626']],
  },
  {
    id: 'POL', zh: '波兰', en: 'Poland', group: 'europe',
    surnames: 'Nowak|诺瓦克 Kowalski|科瓦尔斯基 Wiśniewski|维希涅夫斯基 Wójcik|沃伊奇克 Kowalczyk|科瓦尔奇克 Kamiński|卡明斯基 Zieliński|泽林斯基 Szymański|希曼斯基 Woźniak|沃兹尼亚克 Dąbrowski|东布罗夫斯基 Kozłowski|科兹沃夫斯基 Jankowski|扬科夫斯基 Mazur|马祖尔 Kwiatkowski|克维亚特科夫斯基 Krawczyk|克拉夫奇克 Piotrowski|彼得罗夫斯基 Grabowski|格拉博夫斯基 Pawłowski|帕夫沃夫斯基 Michalski|米哈尔斯基 Zalewski|扎莱夫斯基',
    givenNames: 'Antoni|安东尼 Jan|扬 Aleksander|亚历山大 Nikodem|尼科德姆 Franciszek|弗朗齐谢克 Jakub|雅库布 Leon|莱昂 Mikołaj|米科瓦伊 Stanisław|斯坦尼斯瓦夫 Filip|菲利普 Piotr|彼得 Wojciech|沃伊切赫 Kacper|卡茨佩尔 Szymon|希蒙 Dawid|达维德 Mateusz|马特乌什 Michał|米哈乌 Kamil|卡米尔 Bartosz|巴尔托什 Sebastian|塞巴斯蒂安',
    placePre: 'Biał|比亚沃 Czar|恰尔 Zielon|绿 Now|诺沃 Star|斯塔罗 Wisł|维斯瓦 Gór|戈尔 Pomor|波美拉',
    placeSuf: 'gród|格鲁德 pole|波莱 wice|维采 ków|科夫 bork|博尔克 stów|斯图夫',
    affixes: 'KS|KS|pre GKS|GKS|pre Lech|莱赫|pre Wisła|维斯瓦|pre Pogoń|波贡|pre FC|FC|suf',
    palettes: [['#DC2626', '#F8FAFC'], ['#2563EB', '#F8FAFC'], ['#15803D', '#F8FAFC']],
  },
  {
    id: 'SWE', zh: '瑞典', en: 'Sweden', group: 'europe',
    surnames: 'Andersson|安德森 Johansson|约翰森 Karlsson|卡尔森 Nilsson|尼尔森 Eriksson|埃里克森 Larsson|拉尔森 Olsson|奥尔森 Persson|佩尔森 Svensson|斯文森 Gustafsson|古斯塔夫森 Pettersson|佩特森 Jonsson|永森 Jansson|扬森 Hansson|汉森 Bengtsson|本特森 Lindberg|林德伯格 Lindqvist|林德奎斯特 Lindgren|林德格伦 Bergström|贝里斯特伦 Holm|霍尔姆',
    givenNames: 'Noah|诺亚 William|威廉 Liam|利亚姆 Hugo|雨果 Lucas|卢卡斯 Adam|亚当 Oliver|奥利弗 Matteo|马特奥 Frans|弗兰斯 Elias|埃利亚斯 Viktor|维克托 Alexander|亚历山大 Emil|埃米尔 Filip|菲利普 Oskar|奥斯卡 Albin|阿尔宾 Anton|安东 Isak|伊萨克 Dejan|德扬 Jesper|耶斯佩尔',
    placePre: 'Nord|诺德 Syd|叙德 Sol|索尔 Sjö|湖 Berg|贝格 Skog|斯科格 Kron|克朗 Malm|马尔姆',
    placeSuf: 'borg|堡 hamn|港 stad|斯塔德 vik|维克 holm|霍尔姆 berg|贝格 lund|隆德 dal|达尔',
    affixes: 'IF|IF|suf BK|BK|suf FF|FF|suf IK|IK|suf SK|SK|suf',
    palettes: [['#FACC15', '#2563EB'], ['#2563EB', '#F8FAFC'], ['#15803D', '#F8FAFC']],
  },
  {
    id: 'DEN', zh: '丹麦', en: 'Denmark', group: 'europe',
    surnames: 'Nielsen|尼尔森 Jensen|延森 Hansen|汉森 Pedersen|佩德森 Andersen|安德森 Christensen|克里斯滕森 Larsen|拉森 Sørensen|索伦森 Rasmussen|拉斯穆森 Jørgensen|约根森 Petersen|彼得森 Madsen|马森 Kristensen|克里斯滕森 Olsen|奥尔森 Thomsen|汤姆森 Christiansen|克里斯蒂安森 Poulsen|鲍尔森 Johansen|约翰森 Møller|默勒 Knudsen|克努森',
    givenNames: 'William|威廉 Oscar|奥斯卡 Carl|卡尔 Malthe|马尔特 Emil|埃米尔 Valdemar|瓦尔德马 Noah|诺亚 Aksel|阿克塞尔 August|奥古斯特 Oliver|奥利弗 Rasmus|拉斯穆斯 Mikkel|米克尔 Christian|克里斯蒂安 Kasper|卡斯帕 Andreas|安德烈亚斯 Jonas|约纳斯 Joachim|约阿希姆 Morten|莫滕 Pierre|皮埃尔 Mathias|马蒂亚斯',
    placePre: 'Nord|诺德 Syd|叙德 Øst|奥斯特 Vest|韦斯特 Kyst|海岸 Fjord|峡湾 Kron|克朗 Sol|索尔',
    placeSuf: 'borg|堡 havn|港 by|比 vig|维格 sted|斯特德 holm|霍尔姆 dal|达尔 sund|松德',
    affixes: 'BK|BK|suf IF|IF|suf FC|FC|pre Boldklub|球会|suf FF|FF|suf',
    palettes: [['#DC2626', '#F8FAFC'], ['#FACC15', '#1E3A8A'], ['#2563EB', '#F8FAFC']],
  },
  {
    id: 'SUI', zh: '瑞士', en: 'Switzerland', group: 'europe',
    surnames: 'Müller|穆勒 Meier|迈尔 Schmid|施密德 Keller|凯勒 Weber|韦伯 Huber|胡贝尔 Schneider|施耐德 Meyer|迈尔 Steiner|施泰纳 Fischer|费舍尔 Gerber|格贝尔 Brunner|布伦纳 Baumann|鲍曼 Frei|弗赖 Zimmermann|齐默尔曼 Moser|莫泽 Widmer|维德默 Wyss|维斯 Graf|格拉夫 Roth|罗特',
    givenNames: 'Noah|诺亚 Liam|利亚姆 Matteo|马特奥 Luca|卢卡 Leon|莱昂 Elias|埃利亚斯 Gabriel|加布里埃尔 Louis|路易 Nico|尼科 Yann|扬 Granit|格拉尼特 Manuel|曼努埃尔 Fabian|法比安 Remo|雷莫 Denis|丹尼斯 Ruben|鲁本 Silvan|西尔万 Cedric|塞德里克 Michel|米歇尔 Jonas|约纳斯',
    placePre: 'Alpen|阿尔卑斯 Berg|贝格 See|湖 Tal|塔尔 Hohen|霍恩 Ober|奥伯 Val|瓦尔 Mont|蒙',
    placeSuf: 'burg|堡 dorf|多夫 stadt|施塔特 wil|维尔 bach|巴赫 berg|贝格 heim|海姆 lac|拉克',
    affixes: 'FC|FC|pre BSC|BSC|pre Servette|塞尔维特|pre Grasshopper|草蜢|pre SC|SC|pre',
    palettes: [['#DC2626', '#F8FAFC'], ['#FACC15', '#0F172A'], ['#2563EB', '#F8FAFC']],
  },
  {
    id: 'AUT', zh: '奥地利', en: 'Austria', group: 'europe',
    surnames: 'Gruber|格鲁伯 Huber|胡贝尔 Bauer|鲍尔 Wagner|瓦格纳 Müller|穆勒 Pichler|皮希勒 Moser|莫泽 Mayer|迈尔 Hofer|霍费尔 Leitner|莱特纳 Berger|贝格尔 Fuchs|福克斯 Eder|埃德尔 Fischer|费舍尔 Schmid|施密德 Winkler|温克勒 Weber|韦伯 Schwarz|施瓦茨 Maier|迈尔 Baumgartner|鲍姆加特纳',
    givenNames: 'Paul|保罗 Jakob|雅各布 Elias|埃利亚斯 Maximilian|马克西米利安 Felix|菲利克斯 Noah|诺亚 Leon|莱昂 Tobias|托比亚斯 Jonas|约纳斯 Lukas|卢卡斯 David|大卫 Marcel|马塞尔 Konrad|康拉德 Christoph|克里斯托夫 Marko|马尔科 Stefan|斯特凡 Florian|弗洛里安 Patrick|帕特里克 Alexander|亚历山大 Michael|米歇尔',
    placePre: 'Donau|多瑙 Alpen|阿尔卑斯 Steier|施泰尔 Tirol|蒂罗尔 Hohen|霍恩 Grün|格林 Rot|罗特 Neu|诺伊',
    placeSuf: 'burg|堡 berg|贝格 kirchen|基兴 stadt|施塔特 dorf|多夫 feld|费尔德 tal|塔尔 bach|巴赫',
    affixes: 'SK|SK|pre SV|SV|pre FK|FK|pre Rapid|快速|pre Sturm|风暴|pre FC|FC|pre',
    palettes: [['#DC2626', '#F8FAFC'], ['#15803D', '#F8FAFC'], ['#0F172A', '#F8FAFC']],
  },
  {
    id: 'AUS', zh: '澳大利亚', en: 'Australia', group: 'asia_africa',
    surnames: 'Smith|史密斯 Jones|琼斯 Williams|威廉姆斯 Brown|布朗 Wilson|威尔逊 Taylor|泰勒 Johnson|约翰逊 White|怀特 Martin|马丁 Anderson|安德森 Thompson|汤普森 Nguyen|阮 Thomas|托马斯 Walker|沃克 Harris|哈里斯 Lee|李 Ryan|瑞安 Robinson|罗宾逊 Kelly|凯利 King|金',
    givenNames: 'Oliver|奥利弗 Noah|诺亚 Jack|杰克 Leo|利奥 William|威廉 Henry|亨利 Charlie|查理 Lucas|卢卡斯 Thomas|托马斯 Liam|利亚姆 Mathew|马修 Jackson|杰克逊 Riley|莱利 Mitchell|米切尔 Craig|克雷格 Aaron|亚伦 Harry|哈里 Aziz|阿齐兹 Connor|康纳 Sam|山姆',
    placePre: 'Coral|珊瑚 Harbour|海港 Southern|南境 Gold|黄金 Pacific|太平洋 Outback|内陆 Bay|海湾 Sun|阳',
    placeSuf: 'coast|海岸 bay|湾 port|港 creek|溪 vale|谷 ridge|岭 side|畔 city|城',
    affixes: 'FC|FC|suf United|联|suf City|城|suf Mariners|水手|suf Wanderers|流浪者|suf Victory|胜利|suf',
    palettes: [['#FACC15', '#15803D'], ['#0284C7', '#F8FAFC'], ['#DC2626', '#0F172A']],
  },
  {
    id: 'NGA', zh: '尼日利亚', en: 'Nigeria', group: 'asia_africa',
    surnames: 'Okafor|奥卡福 Adeyemi|阿德耶米 Balogun|巴洛贡 Chukwu|丘库 Ibrahim|易卜拉欣 Musa|穆萨 Ojo|奥乔 Okonkwo|奥孔科沃 Eze|埃泽 Nwosu|恩沃苏 Ndidi|恩迪迪 Iwobi|伊沃比 Lookman|卢克曼 Osimhen|奥斯梅恩 Chukwueze|丘库埃泽 Bassey|巴锡 Aina|艾纳 Onyeka|奥涅卡 Simon|西蒙 Moffi|莫菲',
    givenNames: 'Samuel|萨穆埃尔 Victor|维克托 Emmanuel|埃马努埃尔 Daniel|丹尼尔 Joseph|约瑟夫 David|大卫 Michael|迈克尔 Peter|彼得 Chinedu|奇内杜 Kelechi|凯莱奇 Wilfred|威尔弗雷德 Alex|亚历克斯 Ademola|阿德莫拉 Calvin|卡尔文 Ola|奥拉 Frank|弗兰克 Moses|摩西 Taiwo|泰沃 Ahmed|艾哈迈德 Umar|奥马尔',
    placePre: 'Niger|尼日尔 Delta|三角洲 Benue|贝努埃 Plateau|高原 River|河流 Eko|埃科 Kano|卡诺 Savannah|草原',
    placeSuf: 'star|星 united|联 port|港 city|城 vale|谷 crest|峰',
    affixes: 'FC|FC|suf United|联|suf Pillars|支柱|suf Rangers|流浪者|suf Warriors|勇士|suf Stars|之星|suf',
    palettes: [['#15803D', '#F8FAFC'], ['#059669', '#FACC15'], ['#DC2626', '#F8FAFC']],
  },
  {
    id: 'EGY', zh: '埃及', en: 'Egypt', group: 'asia_africa',
    surnames: 'Hassan|哈桑 Ibrahim|易卜拉欣 Mohamed|穆罕默德 Ahmed|艾哈迈德 Mahmoud|马哈茂德 Ali|阿里 Mostafa|穆斯塔法 El-Sayed|赛义德 Mansour|曼苏尔 Abdelrahman|阿卜杜勒拉赫曼 Tarek|塔里克 Gamal|贾马尔 Soliman|苏莱曼 Farouk|法鲁克 Nabil|纳比勒 Elneny|埃尔内尼 Marmoush|马尔穆什 Hegazi|赫加齐 Ashour|阿舒尔 Sobhi|索比',
    givenNames: 'Mohamed|穆罕默德 Ahmed|艾哈迈德 Omar|奥马尔 Youssef|优素福 Ali|阿里 Karim|卡里姆 Tarek|塔里克 Mostafa|穆斯塔法 Mahmoud|马哈茂德 Hassan|哈桑 Khaled|哈立德 Amr|阿姆尔 Hossam|霍萨姆 Ramy|拉米 Marwan|马尔万 Ziad|齐亚德 Seif|赛义夫 Hamza|哈姆扎 Adam|亚当 Nour|努尔',
    placePre: 'Nile|尼罗 Delta|三角洲 Pharos|法罗斯 Oasis|绿洲 Luxor|卢克索 Red_Sea|红海 Sphinx|狮身',
    placeSuf: 'ia|亚 ah|阿 city|城 port|港 star|星',
    affixes: 'SC|SC|suf FC|FC|suf Club|俱乐部|suf United|联|suf Sporting|体育|pre',
    palettes: [['#DC2626', '#0F172A'], ['#F8FAFC', '#DC2626'], ['#15803D', '#F8FAFC']],
  },
];

export const TIER2_REGIONS: RootMorphRegionData[] = SPECS.map(spec => ({
  descriptor: {
    id: spec.id,
    tier: 2,
    group: spec.group,
    label: { zh: spec.zh, en: spec.en },
    nameOrder: spec.order ?? 'given_first',
    nameSeparator: { zh: spec.sepZh ?? '·', en: ' ' },
  },
  surnames: parseTokens(spec.surnames),
  givenNames: parseTokens(spec.givenNames),
  clubPlacePrefix: parseTokens(spec.placePre),
  clubPlaceSuffix: parseTokens(spec.placeSuf),
  clubAffixes: parseAffixes(spec.affixes),
  paletteWeights: spec.palettes,
}));

export const TIER2_REGION_MAP: Record<string, RootMorphRegionData> = Object.fromEntries(
  TIER2_REGIONS.map(r => [r.descriptor.id, r])
);
