import type { Locale } from './contracts/locales.ts';

/**
 * The page for a caller who asks too often, in every language of the site: the reader can do something about it. The
 * other texts of the interface are in English where they are not translated yet. No native speaker
 * has read these yet.
 */
export const REFUSED: Record<Locale, { title: string; text: (seconds: number) => string }> = {
	ja: {
		title: '検索の回数が多すぎます',
		text: (n) => `この接続から、短い時間に多くの検索がありました。同じ接続を使っているほかの人の検索も含まれます。${n}秒ほど待ってから、ページを読み込み直してください。`
	},
	en: {
		title: 'Too many searches',
		text: (n) => `There were many searches from this connection in a short time. Other people who use the same connection count too. Please wait about ${n} seconds and load the page again.`
	},
	de: {
		title: 'Zu viele Suchen',
		text: (n) => `Über diese Verbindung wurde in kurzer Zeit sehr oft gesucht. Auch andere, die dieselbe Verbindung nutzen, zählen mit. Bitte warte etwa ${n} Sekunden und lade die Seite neu.`
	},
	es: {
		title: 'Demasiadas búsquedas',
		text: (n) => `Se hicieron muchas búsquedas desde esta conexión en poco tiempo. También cuentan las de otras personas que usan la misma conexión. Espera unos ${n} segundos y vuelve a cargar la página.`
	},
	'es-ES': {
		title: 'Demasiadas búsquedas',
		text: (n) => `Se han hecho muchas búsquedas desde esta conexión en poco tiempo. También cuentan las de otras personas que usan la misma conexión. Espera unos ${n} segundos y vuelve a cargar la página.`
	},
	fr: {
		title: 'Trop de recherches',
		text: (n) => `De nombreuses recherches ont été faites depuis cette connexion en peu de temps. Celles des autres personnes qui utilisent la même connexion comptent aussi. Attendez environ ${n} secondes, puis rechargez la page.`
	},
	it: {
		title: 'Troppe ricerche',
		text: (n) => `Da questa connessione sono state fatte molte ricerche in poco tempo. Contano anche quelle di altre persone che usano la stessa connessione. Attendi circa ${n} secondi e ricarica la pagina.`
	},
	ko: {
		title: '검색 횟수가 너무 많습니다',
		text: (n) => `이 연결에서 짧은 시간에 많은 검색이 있었습니다. 같은 연결을 사용하는 다른 사람의 검색도 포함됩니다. ${n}초 정도 기다린 후 페이지를 새로 고쳐 주세요.`
	},
	pl: {
		title: 'Zbyt wiele wyszukiwań',
		text: (n) => `Z tego połączenia w krótkim czasie wykonano wiele wyszukiwań. Liczą się też wyszukiwania innych osób korzystających z tego samego połączenia. Odczekaj około ${n} sekund i odśwież stronę.`
	},
	'pt-BR': {
		title: 'Buscas demais',
		text: (n) => `Muitas buscas foram feitas a partir desta conexão em pouco tempo. As de outras pessoas que usam a mesma conexão também contam. Aguarde cerca de ${n} segundos e recarregue a página.`
	},
	tr: {
		title: 'Çok fazla arama',
		text: (n) => `Bu bağlantıdan kısa sürede çok sayıda arama yapıldı. Aynı bağlantıyı kullanan başka kişilerin aramaları da sayılır. Lütfen yaklaşık ${n} saniye bekleyip sayfayı yeniden yükleyin.`
	},
	'zh-Hans': {
		title: '搜索次数过多',
		text: (n) => `此网络连接在短时间内进行了多次搜索。使用同一连接的其他人的搜索也会计算在内。请等待约${n}秒，然后重新加载页面。`
	},
	'zh-Hant': {
		title: '搜尋次數過多',
		text: (n) => `此網路連線在短時間內進行了多次搜尋。使用同一連線的其他人的搜尋也會計算在內。請等待約${n}秒，然後重新載入頁面。`
	}
};
