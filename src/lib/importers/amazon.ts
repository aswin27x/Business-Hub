// Amazon export layouts depend on report type and locale. Do not infer columns.
export const amazonMappingStatus = "Please provide a sample Amazon orders CSV so its exact headers can be mapped safely.";
export function detectAmazonHeaders(_headers:string[]):false{void _headers;return false;}