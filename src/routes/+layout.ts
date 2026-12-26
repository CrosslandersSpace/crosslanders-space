/**
 * Pages are sent finished and nothing in them needs a script: links, forms and `details` are enough.
 * So no script is loaded, and the data is not sent a second time for it. A page that needs one later
 * sets `csr = true` for itself.
 */
export const csr = false;
