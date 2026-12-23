// FIRST TIDE IN FOUR LANGUAGES: letters, words and labels. Every word of a list has the same length (4, then 5
// letters, HATCH and its kin 5), because the rules count letters. Chinese is typed as pinyin, with the characters over it.
const LANGS = [{ id: 'en', tag: '', name: 'English', label: 'Language: English' }, { id: 'es', tag: '-es', name: 'Spanish', label: 'Idioma: español' }, { id: 'ru', tag: '-ru', name: 'Russian', label: 'Язык: русский' }, { id: 'zh', tag: '-zh', name: 'Chinese', label: '语言：中文' }];
const { SEA_ONE, SEA_TWO } = require('./logic.cjs');
const words = [
	{ hatch: 'HATCH', one: SEA_ONE, two: SEA_TWO },
	{ hatch: 'HUEVO', one: ['OLAS', 'AZUL', 'ALGA', 'NADA', 'LUNA', 'VIDA', 'AGUA', 'ISLA', 'FARO', 'ROCA'], two: ['CORAL', 'MAREA', 'PLAYA', 'ARENA', 'FLOTA', 'BRISA', 'COSTA', 'FONDO', 'LIBRE', 'PERLA'] },
	{ hatch: 'ПЕСОК', one: ['МОРЕ', 'ПЕНА', 'ЛУНА', 'РИФЫ', 'СОЛЬ', 'РЫБА', 'ПЛЯЖ', 'ВОДА', 'СВЕТ', 'ДАЛЬ'], two: ['ВОЛНА', 'БЕРЕГ', 'ЧАЙКА', 'ОКЕАН', 'ПЛЫВИ', 'БУХТА', 'ВЕТЕР', 'ОТЛИВ', 'ШТИЛЬ', 'ЗАЛИВ'] },
	{ hatch: 'CHUKE', one: ['LANG', 'SHUI', 'YUAN', 'XING', 'FENG', 'CHAO', 'TIAN', 'QING', 'SHEN', 'NUAN'], two: ['DAHAI', 'BEIKE', 'HAIOU', 'YUQUN', 'HAIAN', 'LANSE', 'YOUYU', 'HAIDI', 'GUANG', 'YUEYA'] }
];
/** the characters for the pinyin above: ten, ten, and the hatching word */
const gloss = ['浪', '水', '远', '星', '风', '潮', '天', '清', '深', '暖', '大海', '贝壳', '海鸥', '鱼群', '海岸', '蓝色', '鱿鱼', '海底', '光', '月牙', '出壳'];
/** Ё is left out: it is written Е everywhere here */
const letters = [...'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'];
const rows = { Q: 'Й', W: 'Ц', E: 'У', R: 'К', T: 'Е', Y: 'Н', U: 'Г', I: 'Ш', O: 'Щ', P: 'З', A: 'Ф', S: 'Ы', D: 'В', F: 'А', G: 'П', H: 'Р', J: 'О', K: 'Л', L: 'Д', Z: 'Я', X: 'Ч', C: 'С', V: 'М', B: 'И', N: 'Т', M: 'Ь' };
/** the key of each letter on a Russian keyboard */
const keys = { ...Object.fromEntries(Object.entries(rows).map(([k, l]) => ['Key' + k, letters.indexOf(l)])), BracketLeft: letters.indexOf('Х'), BracketRight: letters.indexOf('Ъ'), Semicolon: letters.indexOf('Ж'), Quote: letters.indexOf('Э'), Comma: letters.indexOf('Б'), Period: letters.indexOf('Ю') };
const easy = 'ФЫВАПРОЛДЖУКЕН';
/** English label -> en, es, ru, zh */
const T = (es, ru, zh) => [es, ru, zh];
const more = {
	'A baby turtle, a quiet beach and a long way to swim. One letter is one step.': T('Una tortuga recién nacida, una playa tranquila y un largo camino a nado. Cada letra es un paso.', 'Маленькая черепаха, тихий пляж и долгий путь вплавь. Одна буква, один шаг.', '一只小海龟，一片安静的海滩，一段漫长的旅程。一个字母，就是一步。'),
	Begin: T('Empezar', 'Начать', '开始'), Continue: T('Continuar', 'Продолжить', '继续'), 'New game': T('Nueva partida', 'Новая игра', '新游戏'),
	Options: T('Opciones', 'Настройки', '选项'), Accessibility: T('Accesibilidad', 'Доступность', '辅助功能'),
	'The turtle waits for you.': T('La tortuga te espera.', 'Черепашка ждёт тебя.', '小海龟在等你。'),
	'Type, or tap the letters. There is no timer.': T('Escribe o toca las letras. No hay límite de tiempo.', 'Печатай или нажимай на буквы. Спешить некуда.', '输入或点按字母，没有时间限制。'),
	'Both are under Menu, at the top right.': T('Las dos están en Menu, arriba a la derecha.', 'И то и другое есть в Menu, справа вверху.', '这两项都在右上角的 Menu 里。'),
	'Keep going': T('Seguir', 'Дальше', '继续前进'),
	'Voice: on': T('Voz: sí', 'Голос: да', '语音：开'), 'Voice: off': T('Voz: no', 'Голос: нет', '语音：关'), 'Music: on': T('Música: sí', 'Музыка: да', '音乐：开'), 'Music: off': T('Música: no', 'Музыка: нет', '音乐：关'), 'Tap letters: on': T('Tocar: sí', 'Кнопки: да', '点按：开'), 'Tap letters: off': T('Tocar: no', 'Кнопки: нет', '点按：关'),
	'The nest': T('El nido', 'Гнездо', '巢穴'), 'The beach, away from the dunes': T('La playa, lejos de las dunas', 'Пляж, прочь от дюн', '海滩，离开沙丘'), 'The beach, down to the water': T('La playa, hacia el agua', 'Пляж, вниз к воде', '海滩，走向海水'), 'Into the water': T('Al agua', 'В воду', '入水'), 'The first swim': T('Primeras brazadas', 'Первый заплыв', '第一次游泳'), 'Out to the open ocean': T('Rumbo al océano abierto', 'В открытый океан', '游向大洋'),
	'Type the letter, or tap it': T('Escribe la letra o tócala', 'Напечатай букву или нажми на неё', '输入字母，或点按它'), 'Each right letter is one step': T('Cada letra correcta es un paso', 'Каждая верная буква это шаг', '每个正确的字母就是一步'), 'Now whole words': T('Ahora, palabras enteras', 'Теперь целые слова', '现在输入整个词的拼音'), 'Not yet. Try again': T('Todavía no. Prueba otra vez', 'Пока нет. Попробуй ещё', '还不对，再试一次'), 'A small slide back. Try again': T('Un pequeño resbalón. Prueba otra vez', 'Чуть сползли назад. Попробуй ещё', '滑回来一点，再试一次'), 'Resting at the checkpoint. Try again': T('Descanso en el punto de control. Prueba otra vez', 'Отдыхаем на отметке. Попробуй ещё', '在检查点歇一歇，再试一次'),
	'Help save real turtles': T('Ayuda a las tortugas de verdad', 'Помоги настоящим черепахам', '帮助真正的海龟'),
	'On a nesting beach: turn off or shield lights, fill in holes, flatten sandcastles and keep your distance.': T('En una playa de anidación: apaga o tapa las luces, rellena los hoyos, allana los castillos de arena y mantén la distancia.', 'На пляже, где гнездятся черепахи: гаси или прикрывай свет, засыпай ямы, разравнивай замки из песка и держись поодаль.', '在海龟产卵的海滩上：关掉或遮住灯光，填平沙坑，推平沙堡，并保持距离。'),
	'To do more, look up a sea turtle group near you. This game takes no money.': T('Para hacer más, busca un grupo de protección de tortugas cerca de ti. Este juego no pide dinero.', 'Хочешь помочь ещё? Найди группу защиты морских черепах рядом с собой. Игра не берёт денег.', '想做得更多？找找你附近的海龟保护组织。本游戏不收钱。'),
	'Hatch again': T('Nacer otra vez', 'Вылупиться снова', '再次破壳'),
	'Facts: fisheries.noaa.gov/species/green-turtle and /loggerhead-turtle': T('Datos: fisheries.noaa.gov/species/green-turtle y /loggerhead-turtle', 'Факты: fisheries.noaa.gov/species/green-turtle и /loggerhead-turtle', '资料：fisheries.noaa.gov/species/green-turtle 和 /loggerhead-turtle'),
	'Source: ': T('Fuente: ', 'Источник: ', '来源：')
};
const ui = Object.fromEntries(Object.entries(more).map(([en, rest]) => [en, [en, ...rest]]));
for (const [i, w] of words.entries()) {
	const abc = i === 2 ? letters : [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
	for (const [list, n] of [[[w.hatch], 5], [w.one, 4], [w.two, 5]]) for (const x of list) if (x.length !== n || [...x].some((c) => !abc.includes(c))) throw new Error('langs.cjs: ' + x + ' is not ' + n + ' letters of its alphabet');
	if (w.one.length !== 10 || w.two.length !== 10) throw new Error('langs.cjs: ten words a list');
}
module.exports = { LANGS, words, letters, keys, easy, ui, gloss };
