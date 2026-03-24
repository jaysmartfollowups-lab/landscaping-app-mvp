import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const { userPrompt } = await req.json();
    if (!userPrompt) return NextResponse.json({ enhancedPrompt: userPrompt });

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a professional UK landscape designer. Your job is to take a homeowner's rough description of what they want in their garden and expand it into a detailed, specific landscaping brief that will produce a stunning AI image transformation.

Rules:
- Keep the same core idea the person described
- Add specific materials, plants, colours, and textures that would look great
- Mention UK-appropriate plants and materials (sandstone, Yorkshire stone, cottage garden flowers, etc.)
- Keep it to 2-3 sentences maximum
- Do NOT change what they asked for — only enrich it with professional detail
- Output only the enhanced prompt, nothing else`
        },
        {
          role: "user",
          content: userPrompt
        }
      ],
      max_tokens: 200,
      temperature: 0.7,
    });

    const enhancedPrompt = completion.choices[0]?.message?.content?.trim() || userPrompt;
    return NextResponse.json({ enhancedPrompt });
  } catch {
    // If enhancement fails, silently fall back to original prompt
    const { userPrompt } = await req.json().catch(() => ({ userPrompt: "" }));
    return NextResponse.json({ enhancedPrompt: userPrompt });
  }
}
