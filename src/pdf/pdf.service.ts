import { Injectable, InternalServerErrorException } from '@nestjs/common';
import PdfParse from 'pdf-parse';
import { readFileSync } from 'fs';
import OpenAI from 'openai';

@Injectable()
export class PdfService {
  private openai: OpenAI;

  constructor() {
    // Initialize OpenAI client with API key from environment variable
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  async processPdf(file: Express.Multer.File) {
    try {
      // Extract text from PDF
      const pdfBuffer = readFileSync(file.path);
      const pdfData = await PdfParse(pdfBuffer);

      const extractedText = pdfData.text;
      const pageCount = pdfData.numpages;

      // Generate summary using ChatGPT
      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              'You are a helpful assistant that creates concise summaries of PDF documents. Provide a clear, well-structured summary highlighting the key points.',
          },
          {
            role: 'user',
            content: `Please summarize the following document:\n\n${extractedText}`,
          },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      });

      const summary = completion.choices[0].message.content;

      // Return response with summary and metadata
      return {
        success: true,
        file: {
          originalName: file.originalname,
          filename: file.filename,
          path: file.path,
          size: file.size,
          mimeType: file.mimetype,
        },
        pdf: {
          pageCount,
          textLength: extractedText.length,
          wordCount: extractedText.split(/\s+/).filter(Boolean).length,
        },
        summary: {
          text: summary,
          model: completion.model,
          tokensUsed: {
            prompt: completion.usage.prompt_tokens,
            completion: completion.usage.completion_tokens,
            total: completion.usage.total_tokens,
          },
          finishReason: completion.choices[0].finish_reason,
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to process PDF: ${error.message}`,
      );
    }
  }
}
