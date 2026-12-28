const apiUrl: string | undefined = import.meta.env.VITE_API_URL

// Sem valor padrão de propósito: ele faria o front de uma cópia falar com a API de outra.
if (!apiUrl) throw new Error('VITE_API_URL não definida. Suba o front com "npm run subir" na raiz do projeto.')

export const API_URL: string = apiUrl
