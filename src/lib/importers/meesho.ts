// Meesho export layouts depend on report type and export version. Do not infer columns.
export const meeshoMappingStatus = "Please provide a sample Meesho orders CSV so its exact headers can be mapped safely.";
export function detectMeeshoHeaders(_headers:string[]):false{void _headers;return false;}