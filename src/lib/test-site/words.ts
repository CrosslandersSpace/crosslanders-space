import type { Locale } from '../contracts/locales.ts';

type Words = {
	mark: string;
	/** Beside the mark on every page. */
	brief: string;
	/** On the page that starts the site, and with the notices at the end of every page. */
	note: string;
	/** On the page that starts the site. */
	loading: string;
	/** No answer came for a part of it, and it is asked for again. */
	trying: string;
	/** The browser has no service workers, or not in this window. */
	unsupported: string;
	noScript: string;
	broken: string;
	again: string;
	/** Only the program and the game data of the site, never what the reader has noted. */
	againNote: string;
	paused: string;
};
/** No native speaker has read them yet, except English and Japanese. */
export const TEST_WORDS: Record<Locale, Words> = {
	ja: {
		mark: 'テスト版',
		brief: '非公式のファンサイト',
		note: '開発中の公開テストページです。内容には誤りや抜けがあり、予告なく変わります。Spry Foxとは関係のない非公式のファンプロジェクトです。',
		loading: 'サイトを読み込んでいます…',
		trying: '接続が途切れました。続けて読み込んでいます…',
		unsupported: 'このテスト版は、このブラウザーまたはこのウィンドウでは動きません。プライベートウィンドウの場合は通常のウィンドウで、それ以外は最新のSafari、Chrome、Edge、Firefoxで開いてください。',
		noScript: 'このテスト版にはJavaScriptが必要です。ブラウザーの設定で有効にしてください。',
		broken: 'サイトを読み込めませんでした。',
		again: '読み込み直す',
		againNote: 'サイトのプログラムとゲームデータだけを入れ替えます。自分の記録とボードはそのまま残ります。',
		paused: 'テスト版は現在お休みしています。自分の記録とボードはこのブラウザーに残っています。'
	},
	en: {
		mark: 'Test version',
		brief: 'Unofficial fan site',
		note: 'A public test page that is still being built. Contents can be wrong or missing and change without notice. An unofficial fan project, not affiliated with Spry Fox.',
		loading: 'Loading the site…',
		trying: 'The connection was interrupted. Still trying…',
		unsupported: 'This test version does not work in this browser or this window. If this is a private window, use a normal one; otherwise use a current Safari, Chrome, Edge or Firefox.',
		noScript: 'This test version needs JavaScript. Please turn it on in your browser.',
		broken: 'The site could not be loaded.',
		again: 'Load it again',
		againNote: 'Only the program and the game data of the site are replaced. Your records and boards stay.',
		paused: 'The test version is paused at the moment. Your records and boards are still in this browser.'
	},
	de: {
		mark: 'Testversion',
		brief: 'Inoffizielle Fanseite',
		note: 'Eine öffentliche Testseite, an der noch gebaut wird. Inhalte können falsch sein oder fehlen und ändern sich ohne Ankündigung. Ein inoffizielles Fanprojekt ohne Verbindung zu Spry Fox.',
		loading: 'Die Website wird geladen …',
		trying: 'Die Verbindung wurde unterbrochen. Es wird weiter versucht …',
		unsupported: 'Diese Testversion funktioniert in diesem Browser oder Fenster nicht. Nimm statt eines privaten Fensters ein normales, sonst einen aktuellen Safari, Chrome, Edge oder Firefox.',
		noScript: 'Diese Testversion braucht JavaScript. Bitte schalte es im Browser ein.',
		broken: 'Die Website konnte nicht geladen werden.',
		again: 'Neu laden',
		againNote: 'Nur das Programm und die Spieldaten der Website werden ersetzt. Deine Einträge und Boards bleiben.',
		paused: 'Die Testversion macht gerade Pause. Deine Einträge und Boards sind noch in diesem Browser.'
	},
	es: {
		mark: 'Versión de prueba',
		brief: 'Sitio de fans no oficial',
		note: 'Página de prueba pública todavía en construcción. El contenido puede tener errores o faltar y cambia sin aviso. Proyecto de fans no oficial, sin relación con Spry Fox.',
		loading: 'Cargando el sitio…',
		trying: 'Se interrumpió la conexión. Seguimos intentándolo…',
		unsupported: 'Esta versión de prueba no funciona en este navegador o en esta ventana. Si es una ventana privada, usa una normal; si no, usa una versión actual de Safari, Chrome, Edge o Firefox.',
		noScript: 'Esta versión de prueba necesita JavaScript. Actívalo en tu navegador.',
		broken: 'No se pudo cargar el sitio.',
		again: 'Volver a cargar',
		againNote: 'Solo se reemplazan el programa y los datos del juego del sitio. Tus registros y tableros se conservan.',
		paused: 'La versión de prueba está en pausa. Tus registros y tableros siguen en este navegador.'
	},
	'es-ES': {
		mark: 'Versión de prueba',
		brief: 'Web de fans no oficial',
		note: 'Página de prueba pública todavía en construcción. El contenido puede tener errores o faltar y cambia sin previo aviso. Proyecto de fans no oficial, sin relación con Spry Fox.',
		loading: 'Cargando el sitio…',
		trying: 'Se ha interrumpido la conexión. Seguimos intentándolo…',
		unsupported: 'Esta versión de prueba no funciona en este navegador o en esta ventana. Si es una ventana privada, usa una normal; si no, usa una versión actual de Safari, Chrome, Edge o Firefox.',
		noScript: 'Esta versión de prueba necesita JavaScript. Actívalo en tu navegador.',
		broken: 'No se ha podido cargar el sitio.',
		again: 'Volver a cargar',
		againNote: 'Solo se sustituyen el programa y los datos del juego del sitio. Tus registros y tableros se conservan.',
		paused: 'La versión de prueba está en pausa. Tus registros y tableros siguen en este navegador.'
	},
	fr: {
		mark: 'Version de test',
		brief: 'Site de fans non officiel',
		note: 'Page de test publique encore en construction. Le contenu peut être faux ou incomplet et change sans préavis. Projet de fans non officiel, sans lien avec Spry Fox.',
		loading: 'Chargement du site…',
		trying: 'La connexion a été interrompue. Nouvel essai en cours…',
		unsupported: 'Cette version de test ne fonctionne pas dans ce navigateur ou cette fenêtre. Si c’est une fenêtre privée, utilisez une fenêtre normale ; sinon, une version récente de Safari, Chrome, Edge ou Firefox.',
		noScript: 'Cette version de test a besoin de JavaScript. Activez-le dans votre navigateur.',
		broken: 'Le site n’a pas pu être chargé.',
		again: 'Recharger',
		againNote: 'Seuls le programme et les données de jeu du site sont remplacés. Vos notes et vos tableaux restent.',
		paused: 'La version de test est en pause. Vos notes et vos tableaux sont toujours dans ce navigateur.'
	},
	it: {
		mark: 'Versione di prova',
		brief: 'Sito di fan non ufficiale',
		note: 'Pagina di prova pubblica ancora in costruzione. I contenuti possono essere errati o mancare e cambiano senza preavviso. Progetto di fan non ufficiale, non legato a Spry Fox.',
		loading: 'Caricamento del sito…',
		trying: 'La connessione si è interrotta. Nuovo tentativo in corso…',
		unsupported: 'Questa versione di prova non funziona in questo browser o in questa finestra. Se è una finestra privata, usane una normale; altrimenti usa una versione recente di Safari, Chrome, Edge o Firefox.',
		noScript: 'Questa versione di prova richiede JavaScript. Attivalo nel browser.',
		broken: 'Non è stato possibile caricare il sito.',
		again: 'Ricarica',
		againNote: 'Vengono sostituiti solo il programma e i dati di gioco del sito. Le tue note e le tue bacheche restano.',
		paused: 'La versione di prova è in pausa. Le tue note e le tue bacheche sono ancora in questo browser.'
	},
	ko: {
		mark: '테스트 버전',
		brief: '비공식 팬 사이트',
		note: '아직 만들고 있는 공개 테스트 페이지입니다. 내용이 틀리거나 빠져 있을 수 있으며 예고 없이 바뀝니다. Spry Fox와 관련 없는 비공식 팬 프로젝트입니다.',
		loading: '사이트를 불러오는 중입니다…',
		trying: '연결이 끊어졌습니다. 계속 시도하고 있습니다…',
		unsupported: '이 테스트 버전은 이 브라우저 또는 이 창에서 작동하지 않습니다. 시크릿 창이라면 일반 창에서, 아니면 최신 Safari, Chrome, Edge, Firefox에서 열어 주세요.',
		noScript: '이 테스트 버전에는 JavaScript가 필요합니다. 브라우저 설정에서 켜 주세요.',
		broken: '사이트를 불러오지 못했습니다.',
		again: '다시 불러오기',
		againNote: '사이트의 프로그램과 게임 데이터만 바뀝니다. 내 기록과 보드는 그대로 남습니다.',
		paused: '테스트 버전을 잠시 쉬고 있습니다. 내 기록과 보드는 이 브라우저에 남아 있습니다.'
	},
	pl: {
		mark: 'Wersja testowa',
		brief: 'Nieoficjalna strona fanowska',
		note: 'Publiczna strona testowa, nadal w budowie. Treści mogą być błędne lub niepełne i zmieniają się bez zapowiedzi. Nieoficjalny projekt fanowski, niezwiązany ze Spry Fox.',
		loading: 'Wczytywanie strony…',
		trying: 'Połączenie zostało przerwane. Trwają kolejne próby…',
		unsupported: 'Ta wersja testowa nie działa w tej przeglądarce lub w tym oknie. Zamiast okna prywatnego użyj zwykłego, a w innym razie aktualnej wersji Safari, Chrome, Edge lub Firefox.',
		noScript: 'Ta wersja testowa wymaga JavaScriptu. Włącz go w przeglądarce.',
		broken: 'Nie udało się wczytać strony.',
		again: 'Wczytaj ponownie',
		againNote: 'Wymieniane są tylko program i dane gry na stronie. Twoje zapiski i tablice zostają.',
		paused: 'Wersja testowa jest teraz wstrzymana. Twoje zapiski i tablice nadal są w tej przeglądarce.'
	},
	'pt-BR': {
		mark: 'Versão de teste',
		brief: 'Site de fãs não oficial',
		note: 'Página de teste pública ainda em construção. O conteúdo pode ter erros ou faltar e muda sem aviso. Projeto de fãs não oficial, sem ligação com a Spry Fox.',
		loading: 'Carregando o site…',
		trying: 'A conexão foi interrompida. Ainda tentando…',
		unsupported: 'Esta versão de teste não funciona neste navegador ou nesta janela. Se for uma janela anônima, use uma normal; senão, use uma versão atual do Safari, Chrome, Edge ou Firefox.',
		noScript: 'Esta versão de teste precisa de JavaScript. Ative-o no navegador.',
		broken: 'Não foi possível carregar o site.',
		again: 'Carregar de novo',
		againNote: 'Só o programa e os dados do jogo do site são trocados. Seus registros e quadros continuam.',
		paused: 'A versão de teste está em pausa. Seus registros e quadros continuam neste navegador.'
	},
	tr: {
		mark: 'Test sürümü',
		brief: 'Resmî olmayan hayran sitesi',
		note: 'Hâlâ yapım aşamasında olan herkese açık bir test sayfası. İçerik yanlış ya da eksik olabilir ve haber verilmeden değişir. Spry Fox ile bağlantısı olmayan, resmî olmayan bir hayran projesidir.',
		loading: 'Site yükleniyor…',
		trying: 'Bağlantı kesildi. Denemeye devam ediliyor…',
		unsupported: 'Bu test sürümü bu tarayıcıda veya bu pencerede çalışmıyor. Gizli penceredeyseniz normal bir pencere açın; değilse güncel bir Safari, Chrome, Edge veya Firefox kullanın.',
		noScript: 'Bu test sürümü JavaScript gerektirir. Lütfen tarayıcınızda açın.',
		broken: 'Site yüklenemedi.',
		again: 'Yeniden yükle',
		againNote: 'Yalnızca sitenin programı ve oyun verileri değiştirilir. Kayıtlarınız ve panolarınız kalır.',
		paused: 'Test sürümüne şu anda ara verildi. Kayıtlarınız ve panolarınız hâlâ bu tarayıcıda.'
	},
	'zh-Hans': {
		mark: '测试版',
		brief: '非官方粉丝网站',
		note: '这是仍在制作中的公开测试页面。内容可能有错误或缺失，并会随时更改。本站是与 Spry Fox 无关的非官方粉丝项目。',
		loading: '正在加载网站……',
		trying: '连接中断，正在继续尝试……',
		unsupported: '此测试版无法在当前浏览器或窗口中运行。如果是无痕窗口，请改用普通窗口；否则请使用最新版的 Safari、Chrome、Edge 或 Firefox。',
		noScript: '此测试版需要 JavaScript。请在浏览器中启用。',
		broken: '无法加载网站。',
		again: '重新加载',
		againNote: '只会替换网站的程序和游戏数据。你的记录和看板会保留。',
		paused: '测试版目前暂停。你的记录和看板仍保存在此浏览器中。'
	},
	'zh-Hant': {
		mark: '測試版',
		brief: '非官方粉絲網站',
		note: '這是仍在製作中的公開測試頁面。內容可能有錯誤或缺漏，並會隨時變更。本站是與 Spry Fox 無關的非官方粉絲專案。',
		loading: '正在載入網站……',
		trying: '連線中斷，正在繼續嘗試……',
		unsupported: '此測試版無法在目前的瀏覽器或視窗中運作。如果是無痕視窗，請改用一般視窗；否則請使用最新版的 Safari、Chrome、Edge 或 Firefox。',
		noScript: '此測試版需要 JavaScript。請在瀏覽器中啟用。',
		broken: '無法載入網站。',
		again: '重新載入',
		againNote: '只會更換網站的程式和遊戲資料。你的記錄和看板會保留。',
		paused: '測試版目前暫停。你的記錄和看板仍保存在此瀏覽器中。'
	}
};
