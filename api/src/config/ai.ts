// Qualquer valor de AI_MODE diferente de "openai" é o modo fake, que não precisa de chave.
export const ai = {
  useOpenAI: process.env.AI_MODE === 'openai',
  openaiApiKey: process.env.OPENAI_API_KEY,
}
