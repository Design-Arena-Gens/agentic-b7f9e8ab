import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { Readable } from 'node:stream';

type CategoryKey = 'tech' | 'vlog' | 'shorts' | 'gaming' | 'tutorial';

const CATEGORY_TO_ID: Record<CategoryKey, string> = {
  tech: '28',
  vlog: '22',
  shorts: '22',
  gaming: '20',
  tutorial: '27',
};

const LANGUAGE_CODE_MAP: Record<string, string> = {
  english: 'en',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  portuguese: 'pt',
  hindi: 'hi',
  japanese: 'ja',
  korean: 'ko',
  arabic: 'ar',
};

const REQUIRED_ENV = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'YOUTUBE_REFRESH_TOKEN'] as const;

function assertConfiguration() {
  for (const key of REQUIRED_ENV) {
    if (!process.env[key]) {
      throw new Error(`Missing environment variable: ${key}`);
    }
  }
}

async function fileToBuffer(file: File) {
  const arrayBuffer = await file.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function fetchRemoteVideo(url: string) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch remote video: ${response.status} ${response.statusText}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function uploadVideo({
  videoBuffer,
  title,
  description,
  tags,
  language,
  category,
  publishAt,
  monetization,
  hashtags,
}: {
  videoBuffer: Buffer;
  title: string;
  description: string;
  tags: string[];
  language: string;
  category: CategoryKey;
  publishAt?: string;
  monetization: 'enabled' | 'disabled';
  hashtags: string[];
}) {
  assertConfiguration();

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI,
  );

  oauth2Client.setCredentials({
    refresh_token: process.env.YOUTUBE_REFRESH_TOKEN,
  });

  const youtube = google.youtube({
    version: 'v3',
    auth: oauth2Client,
  });

  const categoryId = CATEGORY_TO_ID[category] ?? '22';
  const publishDate = publishAt ? new Date(publishAt).toISOString() : undefined;
  const languageKey = language?.toLowerCase() ?? 'english';
  const languageCode = LANGUAGE_CODE_MAP[languageKey] ?? 'en';

  const snippet = {
    title,
    description: `${description}\n\n${hashtags.join(' ')}`.trim(),
    tags,
    categoryId,
    defaultLanguage: languageCode,
    defaultAudioLanguage: languageCode,
  };

  const status = {
    privacyStatus: publishDate ? 'private' : 'public',
    selfDeclaredMadeForKids: false,
    embeddable: true,
    license: monetization === 'enabled' ? 'youtube' : 'creativeCommon',
    publicStatsViewable: monetization === 'enabled',
    publishAt: publishDate,
  };

  const media = {
    body: Readable.from(videoBuffer),
  };

  const response = await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet,
      status,
    },
    media,
    notifySubscribers: true,
  });

  return response.data;
}

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const videoFile = form.get('videoFile');
    const videoLink = form.get('videoLink');
    const category = form.get('category') as CategoryKey | null;
    const language = (form.get('language') as string | null) ?? 'English';
    const monetization = (form.get('monetization') as 'enabled' | 'disabled') ?? 'enabled';
    const scheduleTime = form.get('scheduleTime') as string | null;
    const title = (form.get('title') as string | null) ?? 'Untitled Video';
    const description = (form.get('description') as string | null) ?? '';
    const hashtags = form.get('hashtags') ? JSON.parse(form.get('hashtags') as string) : [];
    const tags = form.get('tags') ? JSON.parse(form.get('tags') as string) : [];

    if ((!videoFile || !(videoFile instanceof File)) && !videoLink) {
      return NextResponse.json({ error: 'Provide a video file or a downloadable link.' }, { status: 400 });
    }

    if (!category) {
      return NextResponse.json({ error: 'Category is required.' }, { status: 400 });
    }

    let videoBuffer: Buffer | null = null;

    if (videoFile instanceof File) {
      videoBuffer = await fileToBuffer(videoFile);
    } else if (typeof videoLink === 'string' && videoLink.length > 0) {
      videoBuffer = await fetchRemoteVideo(videoLink);
    }

    if (!videoBuffer || !videoBuffer.length) {
      return NextResponse.json({ error: 'Unable to read video content from the provided source.' }, { status: 400 });
    }

    const data = await uploadVideo({
      videoBuffer,
      title,
      description,
      tags: Array.isArray(tags) ? tags : [],
      language,
      category,
      publishAt: scheduleTime && scheduleTime.length > 0 ? scheduleTime : undefined,
      monetization,
      hashtags: Array.isArray(hashtags) ? hashtags : [],
    });

    return NextResponse.json(
      {
        videoId: data.id ?? null,
        publishAt: scheduleTime && scheduleTime.length > 0 ? scheduleTime : null,
      },
      { status: 200 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unhandled error while pushing to YouTube.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
