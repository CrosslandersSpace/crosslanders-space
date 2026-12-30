/** An element with data for the script of a page: nothing in it is run, and nothing in it can end the element. */
export const dataElement = (part: string, value: unknown) => `<script type="application/json" data-part="${part}">${JSON.stringify(value).replaceAll('<', '\\u003c')}</${'script'}>`;
