
import { GoogleGenAI, GenerateContentResponse, Part } from "@google/genai";

const API_KEY = process.env.API_KEY;
if (!API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const model = 'gemini-2.5-flash';

const getFactCheckPrompt = (input: string, type: 'text' | 'url') => {
  let inputPrompt = '';
  switch (type) {
    case 'text':
      inputPrompt = `Claim: "${input}"`;
      break;
    case 'url':
      inputPrompt = `Content associated with the URL: ${input}`;
      break;
  }

  return `
You are a world-class fact-checking AI. Your goal is to analyze the provided information and determine its veracity using Google Search.

Fact-check the following information.
${inputPrompt}

After your analysis, you MUST respond ONLY with a single JSON object in the following format. Do not include markdown formatting like \`\`\`json.

{
  "verdict": "string",
  "explanation": "string",
  "confidence": "number"
}

Possible values for "verdict" are: "Likely True", "Likely False", "Misleading", "Uncertain / Mixed", "No Consensus".
The "explanation" should be a concise, neutral summary of your findings.
The "confidence" should be a score from 0 to 1.
`;
};

export const verifyInformation = async (
  text: string,
  type: 'text' | 'url'
): Promise<GenerateContentResponse> => {
  try {
    const prompt = getFactCheckPrompt(text, type);
    const contents: Part[] = [{ text: prompt }];

    const response = await ai.models.generateContent({
      model: model,
      contents: { parts: contents },
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    return response;
  } catch (error) {
    console.error("Error verifying information:", error);
    if (error instanceof Error) {
        throw new Error(`Failed to get response from Gemini API: ${error.message}`);
    }
    throw new Error("An unknown error occurred during API call.");
  }
};