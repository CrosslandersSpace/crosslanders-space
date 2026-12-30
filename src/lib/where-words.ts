import type { Locale } from './contracts/locales.ts';
import type { ItemKind } from './contracts/web.ts';

/** The words around a place of the game: the sign before it, that it is made anew, what it rests on, and who is at a landmark. */
type Where = { where: string; changes: string; basis: string; here: string };
export const WHERE: Record<Locale, Where> = {
	en: { where: 'Where', changes: '(the place changes)', basis: 'The place is from the maps of the game that were read. Whether it is always there is not confirmed.', here: 'Who and what is here' },
	ja: { where: 'どこ', changes: '（場所は変わる）', basis: '場所は、読み取ったゲーム内マップによるものです。いつもそこにいる（ある）かは未確認です。', here: 'ここにいる人・あるもの' },
	de: { where: 'Wo', changes: '(der Ort wechselt)', basis: 'Der Ort stammt aus den gelesenen Karten des Spiels. Ob er immer gilt, ist nicht bestätigt.', here: 'Wer und was hier ist' },
	fr: { where: 'Où', changes: '(l’endroit change)', basis: 'Le lieu vient des cartes du jeu qui ont été lues. Rien ne confirme qu’il soit toujours le même.', here: 'Qui et quoi se trouve ici' },
	es: { where: 'Dónde', changes: '(el lugar cambia)', basis: 'El lugar viene de los mapas del juego que se leyeron. No está confirmado que sea siempre ese.', here: 'Quién y qué hay aquí' },
	'es-ES': { where: 'Dónde', changes: '(el lugar cambia)', basis: 'El lugar viene de los mapas del juego que se han leído. No está confirmado que sea siempre ese.', here: 'Quién y qué hay aquí' },
	it: { where: 'Dove', changes: '(il luogo cambia)', basis: 'Il luogo viene dalle mappe del gioco che sono state lette. Non è confermato che sia sempre quello.', here: 'Chi e cosa si trova qui' },
	ko: { where: '어디', changes: '(장소가 바뀜)', basis: '장소는 읽어 들인 게임 지도를 따른 것입니다. 항상 그곳에 있는지는 확인되지 않았습니다.', here: '이곳에 있는 사람과 물건' },
	pl: { where: 'Gdzie', changes: '(miejsce się zmienia)', basis: 'Miejsce pochodzi z odczytanych map gry. Nie potwierdzono, czy zawsze jest to samo.', here: 'Kto i co tu jest' },
	'pt-BR': { where: 'Onde', changes: '(o lugar muda)', basis: 'O lugar vem dos mapas do jogo que foram lidos. Não está confirmado que seja sempre esse.', here: 'Quem e o que está aqui' },
	tr: { where: 'Nerede', changes: '(yeri değişir)', basis: 'Yer, oyunun okunan haritalarından alındı. Her zaman orada olduğu doğrulanmadı.', here: 'Burada kim ve ne var' },
	'zh-Hans': { where: '在哪里', changes: '（地点会变）', basis: '地点来自已读取的游戏地图。是否一直在那里尚未确认。', here: '这里的人和物' },
	'zh-Hant': { where: '在哪裡', changes: '（地點會變）', basis: '地點來自已讀取的遊戲地圖。是否一直在那裡尚未確認。', here: '這裡的人和物' }
};

/** How players ask for a place, before or after the name of what they look for. */
const ASKED: RegExp[] = [
	/(?:\s|は|の|って)*(?:どこ(?:で|に)?(?:いる|います|ある|あります|会える|会えます)?(?:の|ですか|です|か)?|居場所|(?:いる|ある)?場所)$/u,
	/^where(?:['’]s| is| are| can i find| do i find| to find)?(?: the| an?)? | (?:where|location)$/iu,
	/^wo (?:ist|sind|steht|finde ich)(?: der| die| das| den)? | wo$/iu,
	/^où (?:est|sont|se trouve|se trouvent|trouver)(?: les?| la)? | où$/iu,
	/^d[oó]nde (?:est[aá]n?|encontrar|encuentro)(?: a)?(?: el| la| los| las)? | d[oó]nde$/iu,
	/^(?:dove (?:sono|è|si trova|si trovano|trovo|trovare)(?: il| lo| la| i| gli| le)?|dov['’]è(?: il| lo| la)?) | dove$/iu,
	/(?:은|는|이|가)?\s*(?:어디(?:에|서|야|예요|있어|있어요|에 있어|에 있어요|에 있나요)?|위치)$/u,
	/^gdzie (?:jest|są|znajdę|znaleźć) | gdzie$/iu,
	/^onde (?:está|estão|fica|encontro|encontrar|acho)(?: os?| as?)? | onde$/iu,
	/ (?:nerede(?:dir)?|konumu)$/iu,
	/\s*的?(?:在哪[里裡裏儿兒]?|哪[里裡裏]|位置)$/u
];
/** What somebody looks for who asks where it is. null: nobody asked that. */
export function askedWhere(text: string): string | null {
	const plain = text.normalize('NFKC').replace(/^[\s¿]+|[\s?]+$/gu, '');
	const rest = ASKED.flatMap((asked) => (asked.test(plain) ? [plain.replace(asked, '').trim()] : []))[0];
	return rest || null;
}

/** What players call a shop by what it sells. The names of the game do not belong here. */
export const SHOP_WORDS: Partial<Record<ItemKind, Partial<Record<Locale, string>>>> = {
	clothes: { ja: '衣料品店, 服屋, 洋服屋, 仕立屋, 仕立て屋, 服のお店, 服の店', en: 'clothes shop, clothing shop, clothing store, tailor', de: 'kleiderladen, schneider', fr: 'magasin de vêtements, tailleur', es: 'tienda de ropa, sastre', it: 'negozio di vestiti, sarto', ko: '옷가게, 재단사', pl: 'sklep z ubraniami, krawiec', 'pt-BR': 'loja de roupas, alfaiate', tr: 'giyim mağazası, terzi', 'zh-Hans': '服装店, 裁缝', 'zh-Hant': '服裝店, 裁縫' },
	dye: { ja: '染料屋, 染物屋, 染料のお店, 染料の店', en: 'dye shop, dye merchant', de: 'farbenladen, färber', fr: 'magasin de teintures, teinturier', es: 'tienda de tintes, tintorero', it: 'negozio di tinture, tintore', ko: '염료 상점, 염색 가게', pl: 'sklep z barwnikami, farbiarz', 'pt-BR': 'loja de corantes, tintureiro', tr: 'boya dükkanı, boyacı', 'zh-Hans': '染料店, 染坊', 'zh-Hant': '染料店, 染坊' },
	furniture: { ja: '家具屋, 家具店, 家具のお店, 家具の店', en: 'furniture shop, furniture store', de: 'möbelladen, möbelhaus', fr: 'magasin de meubles', es: 'tienda de muebles', it: 'negozio di mobili', ko: '가구점, 가구 가게', pl: 'sklep z meblami', 'pt-BR': 'loja de móveis', tr: 'mobilya mağazası', 'zh-Hans': '家具店', 'zh-Hant': '家具店' }
};
