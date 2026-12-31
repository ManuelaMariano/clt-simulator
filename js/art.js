/** Pixel art original, toda desenhada por código: ícones, personagens e blocos isométricos. */
import { FINE, FRAME, POSES, STRIDE, paintPerson } from './person.js';
import { LOOKS, shade } from './look.js';

export { LOOKS, shade };

// ---------- Ícones (grade de 10 x 10; cada letra é uma cor)
const INK = { K: '#1b1033', W: '#fff8e7', Y: '#ffc93c', O: '#ff8a3d', R: '#ef476f', P: '#9b5de5', B: '#3a86ff', C: '#5ed0fa', G: '#2ec27e', D: '#18794e', N: '#8d5524', S: '#b9b3cc', V: '#5b3a9e', H: '#ff8fb8' };
export const ICONS = {
  energy: '....KKKK..|...KYYYK..|..KYYYK...|.KYYYKKK..|.KYYYYYYK.|..KKKYYYK.|...KYYYK..|..KYYYK...|..KYKK....|..KK......',
  happiness: '..KKKKKK..|.KYYYYYYK.|KYYYYYYYYK|KYKYYYYKYK|KYKYYYYKYK|KYYYYYYYYK|KYKYYYYKYK|KYYKKKKYYK|.KYYYYYYK.|..KKKKKK..',
  health: '..........|.KKK..KKK.|KRRRKKRRRK|KRWRRRRRRK|KRRRRRRRRK|KRRRRRRRRK|.KRRRRRRK.|..KRRRRK..|...KRRK...|....KK....',
  hunger: '..KK......|.KOOK.....|KOYYOK....|KOYYYOK...|.KOYYYOK..|..KOYYYOK.|...KOYYOKK|....KOOKWK|.....KKWWK|.......KK.',
  stress: '...KK.KK..|..KRRKRRK.|.KRRRRRRRK|KKKKKKKKKK|KWWWWWWWWK|KWKKWWKKWK|KWWWWWWWWK|KWWWKKWWWK|KWWKWWKWWK|.KKKKKKKK.',
  knowledge: '..........|KKKKKKKKKK|KBBBKKBBBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBBBKKBBBK|KKKKKKKKKK|....KK....',
  reputation: '....KK....|...KYYK...|...KYYK...|KKKKYYKKKK|KYYYYYYYYK|.KYYYYYYK.|..KYYYYK..|.KYYYYYYK.|.KYYKKYYK.|.KKK..KKK.',
  social: '..KK..KK..|.KPPKKCCK.|.KPPKKCCK.|..KK..KK..|.KPPKKCCK.|KPPPPCCCCK|KPPPPCCCCK|KPPPPCCCCK|KKKKKKKKKK|..........',
  money: '..KKKKKK..|.KGGGGGGK.|KGGWWWWGGK|KGWGGGGGGK|KGGWWWGGGK|KGGGGGWGGK|KGWWWWGGGK|KGGGGGGGGK|.KGGGGGGK.|..KKKKKK..',
  banco: '....KK....|..KKYYKK..|KKYYYYYYKK|KKKKKKKKKK|.KWK.KWK..|.KWK.KWK..|.KWK.KWK..|.KWK.KWK..|KKKKKKKKKK|KYYYYYYYYK',
  zap: '.KKKKKKKK.|KGGGGGGGGK|KGWWWWWWGK|KGGGGGGGGK|KGWWWWGGGK|KGGGGGGGGK|KGGGGGGGGK|.KKGGKKKK.|..KGK.....|..KK......',
  fome: '..KKKKKK..|.KOOOOOOK.|KOWOOWOOOK|KOOOOOOWOK|KKKKKKKKKK|KGGGGGGGGK|KNNNNNNNNK|KKKKKKKKKK|KOOOOOOOOK|.KKKKKKKK.',
  loja: '..KKKKKK..|.KK....KK.|.K......K.|KKKKKKKKKK|KPPPPPPPPK|KPPYPPYPPK|KPPPPPPPPK|KPPYYYYPPK|KPPPPPPPPK|KKKKKKKKKK',
  trampos: '...KKKK...|...K..K...|KKKKKKKKKK|KNNNNNNNNK|KNNNYYNNNK|KKKKYYKKKK|KNNNNNNNNK|KNNNNNNNNK|KNNNNNNNNK|KKKKKKKKKK',
  calendario: '.K.K..K.K.|KKKKKKKKKK|KRRRRRRRRK|KKKKKKKKKK|KWWWWWWWWK|KWKWKWKWWK|KWWWWWWWWK|KWKWKWRWWK|KWWWWWWWWK|KKKKKKKKKK',
  academia: '..........|.KK....KK.|KBBK..KBBK|KBBKKKKBBK|KBBSSSSBBK|KBBSSSSBBK|KBBKKKKBBK|KBBK..KBBK|.KK....KK.|..........',
  faculdade: '....KK....|..KKVVKK..|KKVVVVVVKK|KVVVVVVVVK|KKVVVVVVKK|..KKVVKK.K|..KVKKVK.K|..KVVVVK.K|...KKKK.YK|.........K',
  socialapp: '..KKKKKK..|.KPPPPPPK.|KPPWWWWPPK|KPWPPPPWPK|KPWPRRPWPK|KPWPRRPWPK|KPWPPPPWPK|KPPWWWWPPK|.KPPPPPPK.|..KKKKKK..',
  calculadora: '.KKKKKKKK.|.KCCCCCCK.|.KCCCCCCK.|.KKKKKKKK.|.KWKWKWKK.|.KKKKKKKK.|.KWKWKWKK.|.KKKKKKKK.|.KWKYYYKK.|.KKKKKKKK.',
  food: '..........|...K.K.K..|..K.K.K...|KKKKKKKKKK|KRRRRRRRRK|KWWWWWWWWK|.KWWWWWWK.|.KWWWWWWK.|..KKKKKK..|..........',
  work: '...KKKK...|...K..K...|KKKKKKKKKK|KNNNNNNNNK|KNNNYYNNNK|KKKKYYKKKK|KNNNNNNNNK|KNNNNNNNNK|KNNNNNNNNK|KKKKKKKKKK',
  card: '..........|KKKKKKKKKK|KPPPPPPPPK|KKKKKKKKKK|KKKKKKKKKK|KPPPPPPPPK|KPYYPPWWPK|KPPPPPPPPK|KKKKKKKKKK|..........',
  bus: '.KKKKKKKK.|KBBBBBBBBK|KBCCKCCKBK|KBCCKCCKBK|KBBBBBBBBK|KYBBBBBBRK|KBBBBBBBBK|KKKKKKKKKK|.KSK..KSK.|..K....K..',
  party: '...KKKK...|..KPCPCK..|.KCPCPCPK.|KPCPWPCPCK|KCPCPCPCPK|KPCPCPCPCK|.KCPCPCPK.|..KPCPCK..|...KKKK...|....KK....',
  star: '....KK....|...KYYK...|...KYYK...|KKKKYYKKKK|KYYYYYYYYK|.KYYYYYYK.|..KYYYYK..|.KYYYYYYK.|.KYYKKYYK.|.KKK..KKK.',
  chat: '.KKKKKKKK.|KGGGGGGGGK|KGWWWWWWGK|KGGGGGGGGK|KGWWWWGGGK|KGGGGGGGGK|KGGGGGGGGK|.KKGGKKKK.|..KGK.....|..KK......',
  book: '..........|KKKKKKKKKK|KBBBKKBBBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBWWKKWWBK|KBBBKKBBBK|KKKKKKKKKK|....KK....',
  cart: '..........|KK........|.KKKKKKKKK|..KYYYYYYK|..KYYYYYK.|..KYYYYYK.|..KKKKKK..|...K...K..|..KSK.KSK.|...K...K..',
  sun: '....KK....|.K..KK..K.|..KKYYKK..|..KYYYYK..|KKYYYYYYKK|KKYYYYYYKK|..KYYYYK..|..KKYYKK..|.K..KK..K.|....KK....',
  moon: '...KKKK...|..KWWKK...|.KWWK.....|KWWWK.....|KWWWK.....|KWWWWK...K|KWWWWWKKWK|.KWWWWWWK.|..KKWWKK..|....KK....',
  calendar: '.K.K..K.K.|KKKKKKKKKK|KRRRRRRRRK|KKKKKKKKKK|KWWWWWWWWK|KWKWKWKWWK|KWWWWWWWWK|KWKWKWRWWK|KWWWWWWWWK|KKKKKKKKKK',
  vida: '....KK....|...KGGK...|.KKGGGGKK.|KGGGWGGGGK|KGGWGGGWGK|.KGGGGGGK.|..KKGGKK..|....NN....|...KNNK...|..KKKKKK..',
  heart: '..........|.KKK..KKK.|KRRRKKRRRK|KRWRRRRRRK|KRRRRRRRRK|KRRRRRRRRK|.KRRRRRRK.|..KRRRRK..|...KRRK...|....KK....',
  home: '....KK....|...KRRK...|..KRRRRK..|.KRRRRRRK.|KKKKKKKKKK|.KWWWWWWK.|.KWCWNNWK.|.KWCWNNWK.|.KWWWNNWK.|.KKKKKKKK.',
  dice: '.KKKKKKKK.|KWWWWWWWWK|KWKKWWKKWK|KWKKWWKKWK|KWWWWWWWWK|KWWWWWWWWK|KWKKWWKKWK|KWKKWWKKWK|KWWWWWWWWK|.KKKKKKKK.',
  lock: '...KKKK...|..KSSSSK..|..KS..SK..|..KS..SK..|.KKKKKKKK.|.KYYYYYYK.|.KYYKKYYK.|.KYYKKYYK.|.KYYYYYYK.|.KKKKKKKK.',
  phone: '..KKKKKK..|..KVVVVK..|..KCCCCK..|..KCCCCK..|..KCCCCK..|..KCCCCK..|..KCCCCK..|..KVVVVK..|..KVWWVK..|..KKKKKK..',
  map: 'KKKKKKKKKK|KGGGYKCCCK|KGGYYKCCCK|KGYYGKCRCK|KYYGGKCCCK|KYGGGKYCCK|KGGGGKYYCK|KGGGGKGYYK|KGGGGKGGYK|KKKKKKKKKK',
  gear: '...KKKK...|.KKSSSSKK.|.KSSSSSSK.|KKSSKKSSKK|KSSK..KSSK|KSSK..KSSK|KKSSKKSSKK|.KSSSSSSK.|.KKSSSSKK.|...KKKK...',
  play: '.KK.......|.KGKK.....|.KGGGKK...|.KGGGGGKK.|.KGGGGGGGK|.KGGGGGGGK|.KGGGGGKK.|.KGGGKK...|.KGKK.....|.KK.......',
};
ICONS.night = ICONS.moon;
Object.assign(ICONS, {
  sick: '.......KK.|......KRRK|.....KWRRK|....KWWRK.|...KWWRK..|..KWWRK...|.KRRRK....|KRRRRK....|KRRRRK....|.KKKK.....',
  question: '..KKKKKK..|.KYYYYYYK.|.KYYKKYYK.|.KKKKKYYK.|...KKYYK..|...KYYK...|...KKKK...|...KYYK...|...KYYK...|...KKKK...',
  sad: '..KKKKKK..|.KBBBBBBK.|KBBBBBBBBK|KBKBBBBKBK|KBKBBBBKBK|KBCBBBBBBK|KBCBKKBBBK|KBBKBBKBBK|.KBBBBBBK.|..KKKKKK..',
  check: '..........|........KK|.......KGK|......KGGK|KK...KGGK.|KGK.KGGK..|KGGKGGK...|.KGGGK....|..KGK.....|...K......',
  clock: '..KKKKKK..|.KWWWWWWK.|KWWWKKWWWK|KWWWKKWWWK|KWWWKKWWWK|KWWWKKKKWK|KWWWWWWWWK|KWWWWWWWWK|.KWWWWWWK.|..KKKKKK..',
  help: '..KKKKKK..|.KBBBBBBK.|KBBWWWWBBK|KBWWBBWWBK|KBBBBBWWBK|KBBBWWWBBK|KBBBBBBBBK|KBBBWWBBBK|.KBBBBBBK.|..KKKKKK..',
});

// ---------- Emoções e relógio (grade de 12 x 12)
Object.assign(ICONS, {
  mood_esgotado: '....KKKK....|..KKKSSKKK..|..KSSSSSSK..|..KVVVVVVK..|..KVVVVVVK..|..KVRVVRVK..|..KVVRRVVK..|..KVVRRVVK..|..KVRVVRVK..|..KRRRRRRK..|..KRRRRRRK..|..KKKKKKKK..',
  mood_sobrecarga: '..K.....K...|.KYK...KYKK.|..KYKKKYYK..|.KKHHHKKK...|KHHKHHHHHK..|KHKHHHKHHHK.|KHHHKKHHKHK.|KHKHHHHKHHK.|KHHKHHKHHHK.|.KHHHKHHHK..|..KKKKKKK...|.....KK.....',
  mood_fome: '.K.K.K.KKK..|.K.K.K.KSSK.|.K.K.K.KSSK.|.KKKKK.KSSK.|.KSSSK.KSSK.|..KSK..KSSK.|..KSK..KSK..|..KNK..KNK..|..KNK..KNK..|..KNK..KNK..|..KNK..KNK..|..KKK..KKK..',
  mood_estressado: '.W..W..W..W.|W..W..W..W..|.W.KKKKKK.W.|..KRRRRRRK..|.KRRRRRRRRK.|.KKKRRRRKKK.|.KRWKRRKWRK.|.KRRRRRRRRK.|.KRKKKKKKRK.|.KRKWKWKKRK.|..KRKKKKRK..|...KKKKKK...',
  mood_doente: '...KKKKKK...|..KGGGGGGK..|.KGGGGGGGGK.|.KGKKGGKKGK.|.KGGKGGKGGK.|.KGGGGGGGGK.|.KDGGKKGGKKK|.KDGKRRRSSSK|.KGGGKKKKKKK|..KGGGGGGK..|...KKKKKK...|............',
  mood_desesperado: '............|KK........KK|KWK......KWK|KWWKKKKKKWWK|KWWKGGGGKWWK|.KKGGYYGGKK.|..KGYGGYGK..|..KGYGGYGK..|..KGGYYGGK..|..KKKKKKKK..|....R..R....|...R..R.....',
  mood_na_bad: '...KKKK.....|..KSSSSKKK..|.KSSSSSSSSK.|KSSSSSSSSSSK|KSVSSSSSSVSK|KVVVVVVVVVVK|.KKKKKKKKKK.|..C..C..C...|.CC.CC.CC...|..........C.|...C..C..CC.|..CC.CC.....',
  mood_coracao_partido: '............|.KKK....KKK.|KHHHK..KHHHK|KHWHHKKHHHHK|KHHHHK.KHHHK|KHHHK..KHHHK|KHHHHK.KHHHK|.KHHK.KHHHK.|..KHHK.KHK..|...KHK.KK...|....KKKK....|.....K......',
  mood_solitario: '............|.KKKKKKKKKK.|KBBBBBBBBBBK|KBBBBBBBBBBK|KBWWBWWBWWBK|KBWWBWWBWWBK|KBBBBBBBBBBK|KBBBBBBBBBBK|.KKBBKKKKKK.|..KBK.......|..KK........|............',
  mood_cansado: '.......KKKKK|.......KWWWK|...KKKKKKWKK|..KYYYYKWKK.|.KYYYYYKWWWK|KYYYYYYKKKKK|KKKKYYKKKYK.|KYYYYYYYYYK.|KYYYYKKYYYK.|.KYYYKKYYK..|..KYYYYYK...|...KKKKK....',
  mood_preocupado: '.KKKKKKKK...|.KWWWWWWKK..|.KWSSSSWWK..|.KWWWWWWKKKK|.KWSSSWKYYYK|.KWWWWKYYKYY|.KWKWKYYYKYY|.KWKWKYYYKYY|.KWKWKYYYYYY|.KWKWWKYYKYK|.KKKKKKKYYYK|........KKK.',
  mood_ressaca: '....KKKK....|....KNNK....|....KKKK....|....KDDK....|...KDDDDK...|..KDDDDDDK..|..KWWWWWWK..|..KWKWWKWK..|..KWWKKWWK..|..KWWWWWWK..|..KDDDDDDK..|..KKKKKKKK..',
  mood_arrependido: '....KKKK....|...KK..KK...|...K....K...|.KKKKKKKKKK.|.KPPPPPPPPK.|.KPKPPPPKPK.|.KPKPPPPKPK.|.KPCPPPPPPK.|.KPCPKKPPPK.|.KPPKPPKPPK.|.KPPPPPPPPK.|.KKKKKKKKKK.',
  mood_frustrado: '............|KKKKKKKKKKKK|KOOOOKOOOOOK|KOOOOOOOOOOK|.KORROOORROK|.KOORROKRROK|KOOOKRRROOOK|KOOOORRROOOK|KOOORROKRROK|KOORROOOORRK|KKKKKKKKKKKK|............',
  mood_bateria_social: '..KKK..KKK..|.KSSSKKSSSK.|.KSSSKKSSSK.|..KKK..KKK..|.KSSSKKSSSK.|KSSSSSKSSSSK|KKKKKKKKKKKK|KRRKVVVVVVKK|KRRKVVVVVVVK|KRRKVVVVVVKK|KKKKKKKKKKKK|............',
  mood_apaixonado: '.........KKK|.KKK..KKKKYK|KHHHKKHHKYKK|KHWHHHHKYHK.|KHWHHHKYHHK.|KHHHHKYHHHK.|KHHHKYHHHHK.|.KHKYHHHHK..|.KKYKHHHK...|KYYKKHHK....|KKYK.KK.....|.KK.........',
  mood_realizado: '..KKKKKKKK..|KKKYYYYYYKKK|KYKYWYYYYKYK|KYKYWYYYYKYK|KYKYWYYYYKYK|.KKYYYYYYKK.|..KYYYYYYK..|...KYYYYK...|....KYYK....|....KYYK....|..KKNNNNKK..|..KKKKKKKK..',
  mood_empolgado: '...R...Y..C.|......P.....|.G..K..Y..R.|...KYK....G.|...KYOK.P...|..KOYYOK....|..KYOYYOK.C.|.KYYYOYYOK..|.KOYYYKKK...|KYYOKKK.....|KYKKK.......|KKK.........',
  mood_pos_role: '............|KKKKK..KKKKK|KWWWKYYKWWWK|KYYYKYYKYYYK|KYYYKKKKYYYK|.KYYYKKYYYK.|.KYYYKKYYYK.|..KKK..KKK..|...K....K...|...K....K...|..KKK..KKK..|............',
  mood_economizou: '......KK....|.....KYYK...|......KK.K..|...KKKKKKHK.|..KHHHHHHHK.|.KHHHKKHHKHK|KHHHHHHHHHHK|KHHHHHHHHHKK|.KHHHHHHHHK.|..KHHHHHHK..|..KHKKKKHK..|..KKK..KKK..',
  mood_descansado: '............|KK..........|KNK.........|KNKKKK......|KNKWWWK.....|KNKWWWKKKKKK|KNKKKKBBBBBK|KNKBBBBBBBBK|KNNNNNNNNNNK|KNKKKKKKKKNK|KNK......KNK|KKK......KKK',
  mood_motivado: '.....K......|....KOK.....|....KOOK..K.|...KOOOKKOK.|..KOOOOOOOK.|.KOOYYOOOOOK|.KOYYYYOYOOK|KOOYYYYYYOOK|KOYYWWYYYOOK|KOYYWWWYYOK.|.KOYYWWYOK..|..KKKKKKK...',
  mood_focado: '...KKKKKK...|.KKRRRRRRKK.|.KRRWWWWRRK.|KRRWWWWWWRRK|KRWWWRRWWWRK|KRWWRRRRWWRK|KRWWRRRRWWRK|KRWWWRRWWWRK|KRRWWWWWWRRK|.KRRWWWWRRK.|.KKRRRRRRKK.|...KKKKKK...',
  mood_tranquilo: '......KKKKK.|.....KGGGGGK|.....KKKKKKK|.....KGWWWGK|.KKKKKKKKKKK|KYYYYYKGGGGK|KKKKKKKKKKKK|KYWWWYKGWWGK|KKKKKKKKKKKK|KYYYYYKGGGGK|KKKKKKKKKKK.|............',
  mood_alto_astral: '.....KK.....|.KK.KYYK.KK.|.KYKKYYKKYK.|..KKYYYYKK..|.KKYYYYYYKK.|KYYYKYYKYYYK|KYYYYYYYYYYK|.KKYKYYKYKK.|..KKYKKYKK..|.KYKKYYKKYK.|.KK.KYYK.KK.|.....KK.....',
  mood_em_paz: '............|.....KK.....|....KHHK....|.KK.KHHK.KK.|.KHKHHHHKHK.|.KHHKHHKHHK.|KKHHHKKHHHKK|KHKHHHHHHKHK|KHHKHHHHKHHK|.KHHKKKKHHK.|KDGGGGGGGGDK|.KKKKKKKKKK.',
  mood_confuso: '...KKKKKK...|..KBBBBBBK..|.KBBWWWWBBK.|.KBWWBBWWBK.|KBBWWBBWWBBK|KBBBBBWWBBBK|KBBBBWWBBBBK|KBBBBWWBBBBK|.KBBBBBBBBK.|.KBBBWWBBBK.|..KBBBBBBK..|...KKKKKK...',
  mood_ansioso: '....KKKK....|..KKYYYYKK..|.KYYYYYYYYK.|.KYKYYYYKYK.|KYYYYYYYYYYK|KYCYYYYYYYYK|KYYKKYKKYYYK|KYKYYKYYKYYK|.KYYYYYYYYK.|.KYYYYYYYYK.|..KKYYYYKK..|....KKKK....',
  mood_irritado: '.R........R.|..R.KKKK.R..|...KOOOOK...|..KOOOOOOK..|.KKKOOOOKKK.|.KOKKOOKKOK.|.KOOOOOOOOK.|.KOOKKKKOOK.|.KOKWWWWKOK.|..KOKKKKOK..|...KOOOOK...|....KKKK....',
  mood_orgulhoso: '....KKKK....|...KYYYYK...|..KYYWWYYK..|..KYWYYWYK..|..KYYWWYYK..|...KYYYYK...|..KRKKKKRK..|..KRRKKRRK..|.KRRK..KRRK.|.KRRK..KRRK.|.KRK....KRK.|.KK......KK.',
  mood_saudade: '............|KKKKKKKKKKKK|KWWWWWWWWWWK|KWKWWWWWWKWK|KWWKWWWWKWWK|KWWWKRRKWWWK|KWWKRRRRKWWK|KWKWWRRWWKWK|KKWWWWWWWWKK|KWWWWWWWWWWK|KKKKKKKKKKKK|............',
  mood_ressaca_moral: '...KKKKKK...|..KDDDDDDK..|..KDKKKKDK..|..KDKCCKDK..|..KDKKKKDK..|..KDWWWWDK..|..KDKWWKDK..|..KDWWWWDK..|..KDWKKWDK..|..KDDDDDDK..|...KKKKKK...|............',
  mood_sextou: '.....KK..Y..|.Y..KYYK....|....KYYK..Y.|..KKKKKKKK..|..KOOOOOOKKK|..KOYYYYOK.K|..KOYYYYOK.K|..KOYYYYOKKK|..KOYYYYOK..|..KOOOOOOK..|..KKKKKKKK..|............',
  mood_domingo_noite: '....KKKK....|..KKBBBBKK..|.KBBBWWBBBK.|.KBBWWBBBBK.|KBBWWBBBWBBK|KBBWWBBBBBBK|KBBWWWBBBBBK|KBBBWWWWWBBK|.KBBBWWWBBK.|.KBWBBBBBBK.|..KKBBBBKK..|....KKKK....',
  mood_salario_conta: '............|.KKKKKKKKKK.|KGGGGGGGGGGK|KGWGGKKGGWGK|KGGGKWWKGGGK|KGGKWKKWKGGK|KGGKWKKWKGGK|KGGGKWWKGGGK|KGWGGKKGGWGK|KGGGGGGGGGGK|.KKKKKKKKKK.|............',
  mood_fatura_fechada: '............|KKKKKKKKKKKK|KVVVVVVVVVVK|KKKKKKKKKKKK|KVVVVVVVVVVK|KVYYVVVVVVVK|KVYYVVVVVVVK|KVVVVVRRVVVK|KVWWWVRRVVVK|KVVVVVVVVVVK|KKKKKKKKKKKK|............',
  mood_de_boa: '...KKKKKK...|..KYYYYYYK..|.KYYYYYYYYK.|.KYYYYYYYYK.|KKKKKKKKKKKK|KYKCKKKKCKYK|KYYKKYYKKYYK|KYYYYYYYYYYK|.KYYYYYYKYK.|.KYYKKKKYYK.|..KYYYYYYK..|...KKKKKK...',
  afternoon: '............|.....KK.....|.K...YY...K.|..YK....KY..|...KKKKKK...|..KOOOOOOK..|.KOYYYYYYOK.|KKKKKKKKKKKK|.CCCCCCCCCC.|..OOOOOOOO..|...CCCCCC...|....OOOO....',
  zzz: '.....KKKKK|.....KWWWK|.....KKWKK|......KWWK|KKKKKKKKKK|KWWWWK....|KKKWKK....|.KWKKK....|KWWWWK....|KKKKKK....',
});

/** Ícone como elemento <canvas>, nítido em qualquer tamanho. */
export function icon(name, size = 20) {
  const canvas = document.createElement('canvas');
  // Quase todos têm 10 x 10. Os das emoções têm 12 x 12 e ocupam o quadro inteiro
  canvas.width = canvas.height = (ICONS[name] ?? ICONS.star).indexOf('|');
  canvas.className = 'px-icon';
  canvas.style.width = canvas.style.height = `${size}px`;
  canvas.setAttribute('aria-hidden', 'true');
  drawIcon(canvas.getContext('2d'), name, 0, 0);
  return canvas;
}
export function drawIcon(ctx, name, x, y, scale = 1) {
  (ICONS[name] ?? ICONS.star).split('|').forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    ctx.fillStyle = INK[c];
    ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
  }));
}

const GLYPHS = {
  C: ['.####', '##...', '##...', '##...', '##...', '##...', '.####'], L: ['##...', '##...', '##...', '##...', '##...', '##...', '#####'], T: ['######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
  S: ['.####', '##...', '##...', '.###.', '...##', '...##', '####.'], I: ['##', '##', '##', '##', '##', '##', '##'], M: ['##...##', '###.###', '#######', '##.#.##', '##...##', '##...##', '##...##'],
  U: ['##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '.###.'], A: ['.###.', '##.##', '##.##', '#####', '##.##', '##.##', '##.##'], O: ['.###.', '##.##', '##.##', '##.##', '##.##', '##.##', '.###.'], R: ['####.', '##.##', '##.##', '####.', '####.', '##.##', '##.##'],
};
export const LOGO = { w: 68, h: 38 };
/** Logo animada: cada letra pula na sua vez. */
export function drawLogo(ctx, t) {
  ctx.clearRect(0, 0, LOGO.w, LOGO.h);
  const word = (text, x0, y0, order, size, face, side) => {
    let x = x0;
    [...text].forEach((ch, i) => {
      const wave = (t / 1000 - (order + i) * 0.12) % 3.6;
      const y = y0 - (wave > 0 && wave < 0.36 ? Math.round(Math.sin((wave / 0.36) * Math.PI) * 2) : 0);
      const cells = GLYPHS[ch].flatMap((row, j) => [...row].map((c, n) => (c === '#' ? [x + n * size, y + j * size] : null))).filter(Boolean);
      ctx.fillStyle = INK.K; for (const [a, b] of cells) ctx.fillRect(a - 1, b - 1, size + 2, size + 4);
      ctx.fillStyle = side; for (const [a, b] of cells) ctx.fillRect(a, b + size, size, 2);
      ctx.fillStyle = face; for (const [a, b] of cells) ctx.fillRect(a, b, size, size);
      x += GLYPHS[ch][0].length * size + (size === 1 ? 2 : 4);
    });
  };
  word('CLT', 14, 4, 0, 2, '#ffc93c', '#c8593a');
  word('SIMULATOR', 4, 26, 3, 1, '#fff8e7', '#9b5de5');
}

// ---------- Personagens
const frames = new Map();
const FRAME_LIMIT = 420;
/** Quadro pronto, reaproveitado enquanto a combinação de visual, pose e expressão se repetir. */
function frameOf(look, o) {
  const key = [look.skin, look.hair, look.hairColor, look.outfit, look.acc, look.body ?? 0, look.face ?? 0, o.dir, o.pose, o.frame, o.mood, o.blink ? 1 : 0, o.seat].join();
  let c = frames.get(key);
  if (c) { frames.delete(key); frames.set(key, c); return c; }
  c = document.createElement('canvas');
  c.width = FRAME.w; c.height = FRAME.h;
  c.getContext('2d').putImageData(new ImageData(paintPerson(look, o), FRAME.w, FRAME.h), 0, 0);
  frames.set(key, c);
  if (frames.size > FRAME_LIMIT) frames.delete(frames.keys().next().value);
  return c;
}

/** Pinga a cada poucos segundos, em ritmo próprio de cada pessoa. */
const blinking = (t) => t % 3600 < 130;

/**
 * Desenha uma pessoa com os pés em (x, y), em pixels do cenário.
 * dir: 0 a 7 (ver DIRS). pose: nome em POSES. dist: distância andada, que comanda as pernas.
 */
export function drawPerson(ctx, x, y, look, { t = 0, walk = 0, dist = null, mood = 'normal', dir = 0, pose = null, seat = 8, shadow = true, grid = 1 / FINE } = {}) {
  const name = pose ?? (walk ? 'andar' : 'parado');
  const def = POSES[name];
  const frame = name === 'andar' && dist !== null ? Math.floor((dist / STRIDE) * def.frames) % def.frames : Math.floor(t / def.ms) % def.frames;
  const px = Math.round(x / grid) * grid, py = Math.round(y / grid) * grid;
  if (shadow && !def.headOnly) {
    ctx.fillStyle = 'rgba(20,8,40,.2)'; ctx.fillRect(px - 8, py - 1.5, 16, 3); ctx.fillRect(px - 6.5, py - 2.5, 13, 5);
    ctx.fillStyle = 'rgba(20,8,40,.22)'; ctx.fillRect(px - 5.5, py - 1.5, 11, 3);
  }
  const image = frameOf(look, { dir, pose: name, frame, mood, blink: blinking(t), seat: seat * FINE });
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, px - FRAME.x / FINE, py - FRAME.y / FINE, FRAME.w / FINE, FRAME.h / FINE);
  ctx.imageSmoothingEnabled = smooth;
}

/** Vira-lata caramelo, patrimônio nacional. */
export function drawDog(ctx, x, y, t = 0, flip = false) {
  const r = (c, px, py, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x) + (flip ? 16 - px - w : px), Math.round(y) + py, w, h); };
  const k = '#1b1033', c = '#d08b45', d = '#a8692c', wag = Math.floor(t / 160) % 2;
  r(k, 1, -8, 11, 6); r(c, 2, -7, 9, 4); r(d, 2, -4, 9, 1);
  r(k, 0, -10 - wag, 2, 4); r(c, 1, -9 - wag, 1, 3);
  r(k, 2, -3, 3, 3); r(c, 3, -3, 1, 2); r(k, 8, -3, 3, 3); r(c, 9, -3, 1, 2);
  r(k, 9, -13, 7, 7); r(c, 10, -12, 5, 5); r(d, 9, -13, 2, 4); r(k, 13, -10, 1, 1); r('#fff8e7', 13, -9, 2, 1); r(k, 15, -9, 1, 1);
}

// ---------- Blocos isométricos
export const VIEW = { w: 320, h: 214, ox: 160, oy: 84, tx: 12, ty: 6, size: 10 };
/** Converte (x, y, altura) do cômodo para pixels da tela. */
export const project = (x, y, z = 0) => [VIEW.ox + (x - y) * VIEW.tx, VIEW.oy + (x + y) * VIEW.ty - z];

export class Iso {
  constructor(ctx) { this.ctx = ctx; }

  /** Preenche um polígono linha a linha, sem suavização: mantém o pixel nítido. */
  poly(points, color) {
    const { ctx } = this;
    ctx.fillStyle = color;
    let min = Infinity, max = -Infinity;
    for (const [, y] of points) { min = Math.min(min, y); max = Math.max(max, y); }
    for (let y = Math.floor(min); y < Math.ceil(max); y++) {
      const cy = y + 0.5, xs = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
        if ((y1 <= cy && y2 > cy) || (y2 <= cy && y1 > cy)) xs.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.round(xs[i]), b = Math.round(xs[i + 1]); if (b > a) ctx.fillRect(a, y, b - a, 1); }
    }
  }
  top(x, y, z, w, d, c) { this.poly([project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)], c); }
  /** Plano voltado para a esquerda (y constante). */
  faceY(y, x0, x1, z0, z1, c) { this.poly([project(x0, y, z1), project(x1, y, z1), project(x1, y, z0), project(x0, y, z0)], c); }
  /** Plano voltado para a direita (x constante). */
  faceX(x, y0, y1, z0, z1, c) { this.poly([project(x, y0, z1), project(x, y1, z1), project(x, y1, z0), project(x, y0, z0)], c); }
  box(x, y, z, w, d, h, c) {
    this.faceY(y + d, x, x + w, z, z + h, shade(c, 0.82));
    this.faceX(x + w, y, y + d, z, z + h, shade(c, 0.62));
    this.top(x, y, z + h, w, d, c);
    this.top(x, y, z + h, w, 0.12, shade(c, 1.25));
  }
}
