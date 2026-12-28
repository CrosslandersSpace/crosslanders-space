/**
 * The public test site, built only with `--mode test-site`: the server of the site runs in the browser of the reader,
 * as a service worker, and reads the release from files. Every page says that it is a test version. See the README,
 * "The public test site".
 */
export const TEST_SITE = import.meta.env.MODE === 'test-site';
