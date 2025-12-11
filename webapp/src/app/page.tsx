'use client';

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import styles from './page.module.css';
import { generateSeoSuggestions, SeoPayload } from '@/lib/seo';

type CategoryKey = 'tech' | 'vlog' | 'shorts' | 'gaming' | 'tutorial';
type MonetizationOption = 'enabled' | 'disabled';

const CATEGORY_OPTIONS: { value: CategoryKey; label: string }[] = [
  { value: 'tech', label: 'Tech' },
  { value: 'vlog', label: 'Vlog' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'tutorial', label: 'Tutorial' },
];

const LANGUAGE_OPTIONS = [
  'English',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Hindi',
  'Japanese',
  'Korean',
  'Arabic',
];

interface UploadSummary {
  title: string;
  description: string;
  hashtags: string[];
  tags: string[];
  thumbnailPrompt: string;
  publishAt: string | null;
  videoId?: string;
}

export default function Home() {
  const [videoLink, setVideoLink] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [category, setCategory] = useState<CategoryKey>('tech');
  const [language, setLanguage] = useState<string>('English');
  const [monetization, setMonetization] = useState<MonetizationOption>('enabled');
  const [scheduleTime, setScheduleTime] = useState('');
  const initialSeo = useMemo<SeoPayload>(
    () => generateSeoSuggestions({ sourceInput: '', category: 'tech', language: 'English', monetization: 'enabled' }),
    [],
  );
  const [customTitle, setCustomTitle] = useState(initialSeo.title);
  const [customDescription, setCustomDescription] = useState(initialSeo.description);
  const [customHashtags, setCustomHashtags] = useState(initialSeo.hashtags.join(' '));
  const [customTags, setCustomTags] = useState(initialSeo.tags.join(', '));
  const [customThumbnailPrompt, setCustomThumbnailPrompt] = useState(initialSeo.thumbnailPrompt);
  const [statusMessage, setStatusMessage] = useState<string | null>('Ready when you are.');
  const [statusVariant, setStatusVariant] = useState<'neutral' | 'success' | 'error'>('neutral');
  const [uploading, setUploading] = useState(false);
  const [summary, setSummary] = useState<UploadSummary | null>(null);

  const sourceDescriptor = useMemo(() => {
    if (videoFile) return videoFile.name;
    if (videoLink) return videoLink;
    return 'New Upload';
  }, [videoFile, videoLink]);

  useEffect(() => {
    const nextSeo = generateSeoSuggestions({
      sourceInput: sourceDescriptor,
      category,
      language,
      monetization,
    });
    setCustomTitle(nextSeo.title);
    setCustomDescription(nextSeo.description);
    setCustomHashtags(nextSeo.hashtags.join(' '));
    setCustomTags(nextSeo.tags.join(', '));
    setCustomThumbnailPrompt(nextSeo.thumbnailPrompt);
  }, [sourceDescriptor, category, language, monetization]);

  const parsedHashtags = useMemo(
    () =>
      customHashtags
        .split(/\s+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    [customHashtags],
  );

  const parsedTags = useMemo(
    () =>
      customTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    [customTags],
  );

  const scheduleDisplay = useMemo(() => {
    if (!scheduleTime) return 'Immediate publish';
    try {
      return format(new Date(scheduleTime), 'PPP p');
    } catch {
      return scheduleTime;
    }
  }, [scheduleTime]);

  const handleVideoFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setVideoFile(file ?? null);
  };

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusMessage(null);
    setSummary(null);

    if (!videoFile && !videoLink) {
      setStatusVariant('error');
      setStatusMessage('Provide a video file or source link to continue.');
      return;
    }

    const formData = new FormData();
    if (videoFile) {
      formData.append('videoFile', videoFile);
    }
    if (videoLink) {
      formData.append('videoLink', videoLink);
    }

    formData.append('category', category);
    formData.append('language', language);
    formData.append('monetization', monetization);
    if (scheduleTime) {
      formData.append('scheduleTime', scheduleTime);
    }

    formData.append('title', customTitle);
    formData.append('description', customDescription);
    formData.append('hashtags', JSON.stringify(parsedHashtags));
    formData.append('tags', JSON.stringify(parsedTags));
    formData.append('thumbnailPrompt', customThumbnailPrompt);

    setUploading(true);
    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? 'Upload failed');
      }

      setSummary({
        title: customTitle,
        description: customDescription,
        hashtags: parsedHashtags,
        tags: parsedTags,
        thumbnailPrompt: customThumbnailPrompt,
        publishAt: payload.publishAt ?? scheduleTime ?? null,
        videoId: payload.videoId,
      });
      setStatusVariant('success');
      setStatusMessage('Video upload requested successfully.');
    } catch (error) {
      setStatusVariant('error');
      setStatusMessage(error instanceof Error ? error.message : 'Unexpected upload error.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <div className={styles.badge}>Agentic Uploader</div>
          <h1 className={styles.title}>YouTube Upload Agent</h1>
          <p className={styles.subtitle}>
            Drop in a video file or link, pick your category and language, then let the agent craft optimized metadata, schedule the publish, and push it
            straight to your channel.
          </p>
        </div>
      </header>

      <form className={styles.grid} onSubmit={handleUpload} id="uploadForm">
        <section className={styles.card}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>Source & Settings</span>
            <span className={styles.sectionHint}>{sourceDescriptor}</span>
          </div>

          <div className={styles.stack}>
            <div className={styles.field}>
              <label htmlFor="videoFile">Video File</label>
              <input id="videoFile" name="videoFile" type="file" accept="video/*" onChange={handleVideoFileChange} />
              <p className={styles.helper}>Upload MP4, MOV, or WebM. Optional if you prefer to share a link.</p>
            </div>

            <div className={styles.field}>
              <label htmlFor="videoLink">Video Link</label>
              <input
                  id="videoLink"
                  name="videoLink"
                  type="url"
                  placeholder="https://example.com/video.mp4"
                  value={videoLink}
                  onChange={(event) => setVideoLink(event.target.value)}
              />
              <p className={styles.helper}>Accepted links are direct video downloads or cloud storage share URLs.</p>
            </div>
          </div>

          <div className={styles.twoColumn}>
            <div className={styles.field}>
              <label htmlFor="category">Category</label>
              <select id="category" name="category" value={category} onChange={(event) => setCategory(event.target.value as CategoryKey)}>
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="language">Language</label>
              <select id="language" name="language" value={language} onChange={(event) => setLanguage(event.target.value)}>
                {LANGUAGE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={styles.twoColumn}>
            <div className={styles.field}>
              <label htmlFor="monetization">Monetization</label>
              <select
                id="monetization"
                name="monetization"
                value={monetization}
                onChange={(event) => setMonetization(event.target.value as MonetizationOption)}
              >
                <option value="enabled">Monetize this video</option>
                <option value="disabled">Do not monetize</option>
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="scheduleTime">Schedule Publish</label>
              <input
                id="scheduleTime"
                name="scheduleTime"
                type="datetime-local"
                value={scheduleTime}
                onChange={(event) => setScheduleTime(event.target.value)}
              />
              <p className={styles.helper}>Leave blank to publish immediately after processing.</p>
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>SEO Toolkit</span>
            <span className={styles.sectionHint}>Auto-generated, fully editable</span>
          </div>

          <div className={styles.stack}>
            <div className={styles.field}>
              <label htmlFor="title">SEO Title (60-70 chars)</label>
              <textarea id="title" name="title" value={customTitle} onChange={(event) => setCustomTitle(event.target.value)} maxLength={90} />
              <p className={styles.helper}>{customTitle.length} characters</p>
            </div>

            <div className={styles.field}>
              <label htmlFor="description">SEO Description</label>
              <textarea id="description" name="description" value={customDescription} onChange={(event) => setCustomDescription(event.target.value)} rows={8} />
            </div>

            <div className={styles.field}>
              <label htmlFor="hashtags">Hashtags</label>
              <textarea id="hashtags" name="hashtags" value={customHashtags} onChange={(event) => setCustomHashtags(event.target.value)} />
              <p className={styles.helper}>Separate by spaces. Example: #tech #innovation</p>
            </div>

            <div className={styles.field}>
              <label htmlFor="tags">Video Tags</label>
              <textarea id="tags" name="tags" value={customTags} onChange={(event) => setCustomTags(event.target.value)} />
              <p className={styles.helper}>Comma-separated keywords sent directly to YouTube.</p>
            </div>

            <div className={styles.field}>
              <label htmlFor="thumbnailPrompt">Thumbnail Prompt</label>
              <textarea
                id="thumbnailPrompt"
                name="thumbnailPrompt"
                value={customThumbnailPrompt}
                onChange={(event) => setCustomThumbnailPrompt(event.target.value)}
              />
            </div>
          </div>
        </section>
      </form>

      <div className={styles.actions}>
        <button className={styles.primaryButton} type="submit" form="uploadForm" disabled={uploading}>
          {uploading ? 'Uploading to YouTube…' : 'Upload to YouTube'}
        </button>
        {statusMessage && (
          <p
            className={`${styles.status} ${
              statusVariant === 'success' ? styles.statusSuccess : statusVariant === 'error' ? styles.statusError : ''
            }`}
          >
            {statusMessage}
          </p>
        )}
      </div>

      {summary && (
        <section className={`${styles.card} ${styles.summaryCard}`}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>Final Upload Summary</span>
            <span className={styles.sectionHint}>{scheduleDisplay}</span>
          </div>

          {summary.videoId && (
            <div className={styles.summaryItem}>
              <h4>Video ID</h4>
              <span>{summary.videoId}</span>
            </div>
          )}

          <div className={styles.summaryItem}>
            <h4>Video Title</h4>
            <span>{summary.title}</span>
          </div>

          <div className={styles.summaryItem}>
            <h4>Video Description</h4>
            <pre>{summary.description}</pre>
          </div>

          <div className={styles.summaryItem}>
            <h4>Hashtags</h4>
            <div className={styles.cluster}>
              {summary.hashtags.map((tag) => (
                <span key={tag} className={styles.token}>
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className={styles.summaryItem}>
            <h4>Video Tags</h4>
            <div className={styles.cluster}>
              {summary.tags.map((tag) => (
                <span key={tag} className={styles.token}>
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className={styles.summaryItem}>
            <h4>Thumbnail Prompt</h4>
            <pre>{summary.thumbnailPrompt}</pre>
          </div>
        </section>
      )}

      <footer className={styles.footer}>Fully automated YouTube uploader · SEO optimized · Ready for scheduling</footer>
    </div>
  );
}
