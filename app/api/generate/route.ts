import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

export const maxDuration = 120; // 2 minute timeout

export async function POST(req: NextRequest) {
  try {
    const { imageBase64, prompt, mimeType, maskBase64 } = await req.json();

    if (!imageBase64 || !prompt) {
      return NextResponse.json({ error: "Missing imageBase64 or prompt." }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "OpenAI API key not configured." }, { status: 500 });
    }

    const openai = new OpenAI({ apiKey });

    const mime = mimeType || "image/jpeg";
    const ext = mime.includes("png") ? "png" : "jpg";
    const imageBuffer = Buffer.from(imageBase64, "base64");
    const imageBlob = new Blob([imageBuffer], { type: mime });
    const imageFile = new File([imageBlob], `garden.${ext}`, { type: mime });

    // Mask: transparent areas = AI edits, opaque areas = preserved (buildings/sky/walls)
    let maskFile: File | undefined;
    if (maskBase64) {
      const maskBuffer = Buffer.from(maskBase64, "base64");
      const maskBlob = new Blob([maskBuffer], { type: "image/png" });
      maskFile = new File([maskBlob], "mask.png", { type: "image/png" });
    }

    const response = await openai.images.edit({
      model: "gpt-image-1",
      image: imageFile,
      ...(maskFile ? { mask: maskFile } : {}),
      prompt: `You are a professional landscape designer. Transform ONLY the garden, lawn, and ground-level outdoor areas in this photo based on this instruction: ${prompt}. CRITICAL RULES: 1) Keep the exact same camera angle, perspective, and composition as the original photo. 2) Keep all buildings, house walls, roof, fences, gates, pathways outside the garden area, and sky completely unchanged and pixel-accurate. 3) Only modify the grass, soil, plants, lawn, and garden bed areas. 4) The result must look like a real professional landscape photography shot — photorealistic, not illustrated or AI-generated looking. 5) Match the same lighting conditions, shadows, and time of day as the original photo.`,
      size: "1024x1024",
    });

    const resultBase64 = response.data?.[0]?.b64_json;

    if (!resultBase64) {
      return NextResponse.json({ error: "No image returned from OpenAI." }, { status: 500 });
    }

    return NextResponse.json({ resultBase64 });
  } catch (err: unknown) {
    console.error("Generate error:", err);
    const message = err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
