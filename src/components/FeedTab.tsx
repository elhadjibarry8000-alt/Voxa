import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { formatRelativeTime } from '../lib/constants.ts';
import {
  compressImageFile,
  readFileAsDataUrl,
  triggerDirectDownload,
} from '../lib/media.ts';
import type { Post, Story, UserProfile } from '../types.ts';
import { VerifiedSeal, VoxaAvatar } from './VoxaAvatar.tsx';

interface FeedTabProps {
  currentUser: UserProfile;
  stories: Story[];
  posts: Post[];
  onStoriesChanged: (updater: (prev: Story[]) => Story[]) => void;
  onPostsChanged: (updater: (prev: Post[]) => Post[]) => void;
  onToast: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

type FeedView = 'feed' | 'reels';

const STORY_GRADIENTS = [
  'from-[#00B8FF] via-[#1D6BFF] to-[#03091A]',
  'from-[#F5B82E] via-[#1D6BFF] to-[#03091A]',
  'from-[#0EA5E9] via-[#0B2D6B] to-[#03091A]',
];

export function FeedTab({
  currentUser,
  stories,
  posts,
  onStoriesChanged,
  onPostsChanged,
  onToast,
}: FeedTabProps) {
  const [view, setView] = useState<FeedView>('feed');
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [storyProgress, setStoryProgress] = useState(0);

  // Story composer
  const [showStoryComposer, setShowStoryComposer] = useState(false);
  const [storyText, setStoryText] = useState('');
  const [storyGradientIdx, setStoryGradientIdx] = useState(0);
  const [storyMediaUrl, setStoryMediaUrl] = useState<string | null>(null);
  const [storyMediaType, setStoryMediaType] = useState<'text' | 'image' | 'video'>('text');
  const storyFileRef = useRef<HTMLInputElement | null>(null);

  // Post / Reel composer
  const [showPostComposer, setShowPostComposer] = useState(false);
  const [postType, setPostType] = useState<'photo' | 'reel'>('photo');
  const [postCaption, setPostCaption] = useState('');
  const [postLocation, setPostLocation] = useState('');
  const [postMediaUrl, setPostMediaUrl] = useState<string | null>(null);
  const [postMediaName, setPostMediaName] = useState('');
  const [publishing, setPublishing] = useState(false);
  const postFileRef = useRef<HTMLInputElement | null>(null);

  // Comments drawer
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const filteredPosts = useMemo(() => {
    if (view === 'reels') {
      return posts.filter((p) => p.type === 'reel');
    }
    return posts;
  }, [posts, view]);

  const commentPost = useMemo(
    () => posts.find((p) => p.id === commentPostId) || null,
    [posts, commentPostId]
  );

  // Auto-advance active story viewer
  useEffect(() => {
    if (activeStoryIndex === null) return;
    setStoryProgress(0);
    const story = stories[activeStoryIndex];
    if (story && !story.viewedByMe) {
      void apiRequest(`/api/stories/${story.id}/view`, { method: 'POST' });
      onStoriesChanged((prev) =>
        prev.map((s) => (s.id === story.id ? { ...s, viewedByMe: true } : s))
      );
    }

    const start = Date.now();
    const duration = 5000;
    const interval = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / duration) * 100);
      setStoryProgress(pct);
      if (pct >= 100) {
        if (activeStoryIndex < stories.length - 1) {
          setActiveStoryIndex(activeStoryIndex + 1);
        } else {
          setActiveStoryIndex(null);
        }
      }
    }, 60);
    return () => clearInterval(interval);
  }, [activeStoryIndex, stories.length]);

  const handleStoryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type.startsWith('image/')) {
      const url = await compressImageFile(file, 1080, 0.82);
      setStoryMediaUrl(url);
      setStoryMediaType('image');
    } else if (file.type.startsWith('video/')) {
      const url = await readFileAsDataUrl(file);
      setStoryMediaUrl(url);
      setStoryMediaType('video');
    }
  };

  const publishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    try {
      const res = await apiRequest<{ story: Story }>('/api/stories', {
        method: 'POST',
        body: JSON.stringify({
          mediaType: storyMediaUrl ? storyMediaType : 'text',
          mediaUrl: storyMediaUrl || undefined,
          caption: storyText.trim(),
          gradient: STORY_GRADIENTS[storyGradientIdx],
        }),
      });
      onStoriesChanged((prev) =>
        prev.some((s) => s.id === res.story.id)
          ? prev
          : [{ ...res.story, viewedByMe: true }, ...prev]
      );
      setShowStoryComposer(false);
      setStoryText('');
      setStoryMediaUrl(null);
      setStoryMediaType('text');
      onToast('Statut 24h publié !', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur de publication.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handlePostFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 16_000_000) {
      onToast('Fichier trop volumineux (max 16 Mo).', 'error');
      return;
    }
    setPostMediaName(file.name);
    if (file.type.startsWith('video/')) {
      const url = await readFileAsDataUrl(file);
      setPostMediaUrl(url);
      setPostType('reel');
    } else if (file.type.startsWith('image/')) {
      const url = await compressImageFile(file, 1280, 0.85);
      setPostMediaUrl(url);
    }
  };

  const publishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postMediaUrl) {
      onToast('Choisissez une photo HD ou une vidéo.', 'error');
      return;
    }
    setPublishing(true);
    try {
      const res = await apiRequest<{ post: Post }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          type: postType,
          caption: postCaption.trim(),
          location: postLocation.trim(),
          mediaUrl: postMediaUrl,
          mediaName: postMediaName || `voxa-${postType}.jpg`,
        }),
      });
      onPostsChanged((prev) =>
        prev.some((p) => p.id === res.post.id) ? prev : [res.post, ...prev]
      );
      setShowPostComposer(false);
      setPostCaption('');
      setPostLocation('');
      setPostMediaUrl(null);
      setPostMediaName('');
      onToast(
        postType === 'reel' ? 'Réel publié avec succès !' : 'Photo HD publiée !',
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Publication impossible.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const toggleLike = async (postId: string) => {
    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${postId}/like`, {
        method: 'POST',
      });
      onPostsChanged((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur.', 'error');
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentPostId || !commentDraft.trim()) return;
    try {
      const res = await apiRequest<{ post: Post }>(
        `/api/posts/${commentPostId}/comment`,
        {
          method: 'POST',
          body: JSON.stringify({ text: commentDraft.trim() }),
        }
      );
      onPostsChanged((prev) =>
        prev.map((p) => (p.id === commentPostId ? res.post : p))
      );
      setCommentDraft('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur commentaire.', 'error');
    }
  };

  const sharePost = async (post: Post) => {
    try {
      const res = await apiRequest<{ post: Post }>(`/api/posts/${post.id}/share`, {
        method: 'POST',
      });
      onPostsChanged((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(
          `${post.authorName} sur VOXA : ${post.caption} (${window.location.origin})`
        );
      }
      onToast('Lien copié pour le partage !', 'success');
    } catch {
      onToast('Publication partagée.', 'info');
    }
  };

  const isVideoDataUrl = (url: string) =>
    url.startsWith('data:video/') || /\.(mp4|webm|mov)(\?|$)/i.test(url);

  return (
    <div className="h-full overflow-y-auto bg-[#03091A]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-6 pb-20 lg:pb-10">
        {/* Header & view switcher */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Actus & Réels
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Statuts 24h · Photos HD · Vidéos courtes verticales
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center p-1 rounded-xl bg-[#091839]">
              <button
                type="button"
                onClick={() => setView('feed')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  view === 'feed'
                    ? 'bg-[#122D66] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Fil
              </button>
              <button
                type="button"
                onClick={() => setView('reels')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  view === 'reels'
                    ? 'bg-[#122D66] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Réels
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowPostComposer(true)}
              className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap voxa-glow-btn"
            >
              <Plus className="w-4 h-4" />
              Publier
            </button>
          </div>
        </header>

        {/* 24h Stories Strip */}
        <section aria-label="Statuts et Stories 24h" className="overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex items-start gap-3.5 pb-2">
            {/* Add story button */}
            <button
              type="button"
              onClick={() => setShowStoryComposer(true)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] cursor-pointer group"
            >
              <div className="relative w-16 h-16 rounded-full bg-[#091A3D] border border-dashed border-[#00B8FF]/55 flex items-center justify-center group-hover:bg-[#0D2558] transition-colors">
                <Plus className="w-6 h-6 text-[#00B8FF]" />
              </div>
              <span className="text-xs text-slate-300 truncate w-full text-center">
                Ajouter
              </span>
            </button>

            {stories.map((story, idx) => (
              <button
                key={story.id}
                type="button"
                onClick={() => setActiveStoryIndex(idx)}
                className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] cursor-pointer group"
              >
                <div
                  className={`p-[2.5px] rounded-full transition-transform group-hover:scale-105 ${
                    story.viewedByMe
                      ? 'bg-slate-600/50'
                      : 'bg-gradient-to-tr from-[#1D6BFF] via-[#00B8FF] to-[#F5B82E]'
                  }`}
                >
                  <div className="p-[2px] rounded-full bg-[#03091A]">
                    <VoxaAvatar
                      src={story.authorAvatar}
                      name={story.authorName}
                      size="lg"
                      className="pointer-events-none"
                    />
                  </div>
                </div>
                <span className="text-xs text-slate-200 truncate w-full text-center">
                  {story.authorName}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Feed Grid or Vertical Reels View */}
        {view === 'reels' ? (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPosts.map((reel) => {
              const liked = reel.likes.includes(currentUser.id);
              return (
                <article
                  key={reel.id}
                  className="relative aspect-[9/16] rounded-3xl overflow-hidden bg-[#07122B] border border-sky-400/18 group"
                >
                  {isVideoDataUrl(reel.mediaUrl) ? (
                    <video
                      src={reel.mediaUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={reel.mediaUrl}
                      alt={reel.caption || 'Réel VOXA'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25 pointer-events-none" />

                  {/* Right vertical action rail */}
                  <div className="absolute right-3 bottom-20 flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void toggleLike(reel.id)}
                      className="flex flex-col items-center gap-0.5 text-white cursor-pointer"
                    >
                      <span
                        className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center ${
                          liked ? 'bg-rose-500/85' : 'bg-black/45 hover:bg-black/65'
                        }`}
                      >
                        <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
                      </span>
                      <span className="text-[11px] font-medium tabular-nums">
                        {reel.likes.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentPostId(reel.id)}
                      className="flex flex-col items-center gap-0.5 text-white cursor-pointer"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md flex items-center justify-center">
                        <MessageCircle className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-medium tabular-nums">
                        {reel.comments.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void sharePost(reel)}
                      className="flex flex-col items-center gap-0.5 text-white cursor-pointer"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md flex items-center justify-center">
                        <Share2 className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-medium tabular-nums">
                        {reel.sharesCount}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDirectDownload(
                          reel.mediaUrl,
                          reel.mediaName || 'voxa-reel'
                        )
                      }
                      title="Télécharger"
                      className="w-11 h-11 rounded-full bg-black/45 hover:bg-[#00B8FF] text-white backdrop-blur-md flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Download className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Bottom author & caption */}
                  <div className="absolute left-4 right-16 bottom-4 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <VoxaAvatar
                        src={reel.authorAvatar}
                        name={reel.authorName}
                        size="xs"
                      />
                      <span className="text-sm font-semibold text-white truncate">
                        {reel.authorName}
                      </span>
                      {reel.authorVerified && <VerifiedSeal size="sm" />}
                    </div>
                    <p className="text-xs text-slate-100 line-clamp-2 leading-relaxed">
                      {reel.caption}
                    </p>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <section className="max-w-2xl mx-auto space-y-6">
            {filteredPosts.map((post) => {
              const liked = post.likes.includes(currentUser.id);
              return (
                <article
                  key={post.id}
                  className="rounded-3xl bg-[#07122B] border border-sky-400/15 overflow-hidden"
                >
                  {/* Author row */}
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <VoxaAvatar
                        src={post.authorAvatar}
                        name={post.authorName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm text-white truncate">
                            {post.authorName}
                          </span>
                          {post.authorVerified && <VerifiedSeal size="sm" />}
                        </div>
                        <p className="text-xs text-slate-400 truncate">
                          {[post.location, formatRelativeTime(post.createdAt)]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDirectDownload(
                          post.mediaUrl,
                          post.mediaName || 'voxa-media'
                        )
                      }
                      title="Télécharger en HD"
                      className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-sky-300 hover:text-white cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Media */}
                  <div className="relative bg-[#040B1E] overflow-hidden">
                    {isVideoDataUrl(post.mediaUrl) ? (
                      <video
                        src={post.mediaUrl}
                        controls
                        className="w-full max-h-[540px] object-contain"
                      />
                    ) : (
                      <img
                        src={post.mediaUrl}
                        alt={post.caption || 'Publication VOXA'}
                        referrerPolicy="no-referrer"
                        className={`w-full object-cover ${
                          post.type === 'reel' ? 'max-h-[540px]' : 'aspect-[4/3]'
                        }`}
                      />
                    )}
                  </div>

                  {/* Action bar */}
                  <div className="px-4 py-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => void toggleLike(post.id)}
                          className={`min-h-[40px] flex items-center gap-1.5 text-sm font-medium cursor-pointer transition-colors ${
                            liked
                              ? 'text-rose-400'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
                          <span className="tabular-nums">{post.likes.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCommentPostId(post.id)}
                          className="min-h-[40px] flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
                        >
                          <MessageCircle className="w-5 h-5" />
                          <span className="tabular-nums">{post.comments.length}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void sharePost(post)}
                          className="min-h-[40px] flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-[#00B8FF] cursor-pointer"
                        >
                          <Share2 className="w-5 h-5" />
                          <span className="tabular-nums">{post.sharesCount}</span>
                        </button>
                      </div>
                      <span className="text-xs text-slate-400">
                        {post.type === 'reel' ? 'Réel HD' : 'Photo HD'}
                      </span>
                    </div>

                    {post.caption && (
                      <p className="text-sm text-slate-200 leading-relaxed">
                        <span className="font-semibold text-white mr-1.5">
                          {post.authorUsername}
                        </span>
                        {post.caption}
                      </p>
                    )}

                    {post.comments.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCommentPostId(post.id)}
                        className="text-xs text-slate-400 hover:text-sky-300 cursor-pointer"
                      >
                        Voir les {post.comments.length} commentaire(s)
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>

      {/* Fullscreen Story Viewer */}
      {activeStoryIndex !== null && stories[activeStoryIndex] && (
        <div
          className="fixed inset-0 z-50 bg-black flex items-center justify-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md h-dvh sm:h-[88vh] sm:rounded-3xl overflow-hidden bg-[#07122B]">
            {/* Story content */}
            {stories[activeStoryIndex].mediaType === 'image' &&
            stories[activeStoryIndex].mediaUrl ? (
              <img
                src={stories[activeStoryIndex].mediaUrl}
                alt={stories[activeStoryIndex].caption}
                className="w-full h-full object-cover"
              />
            ) : stories[activeStoryIndex].mediaType === 'video' &&
              stories[activeStoryIndex].mediaUrl ? (
              <video
                src={stories[activeStoryIndex].mediaUrl}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className={`w-full h-full flex items-center justify-center p-8 text-center bg-gradient-to-br ${
                  stories[activeStoryIndex].gradient || STORY_GRADIENTS[0]
                }`}
              >
                <p className="font-display text-2xl font-bold text-white leading-snug">
                  {stories[activeStoryIndex].caption}
                </p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/75 pointer-events-none" />

            {/* Top progress segments */}
            <div className="absolute top-3 left-3 right-3 z-20 flex gap-1.5">
              {stories.map((s, idx) => (
                <div
                  key={s.id}
                  className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden"
                >
                  <div
                    className="h-full bg-white transition-none"
                    style={{
                      width:
                        idx < activeStoryIndex
                          ? '100%'
                          : idx === activeStoryIndex
                          ? `${storyProgress}%`
                          : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Author header */}
            <div className="absolute top-7 left-3 right-3 z-20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <VoxaAvatar
                  src={stories[activeStoryIndex].authorAvatar}
                  name={stories[activeStoryIndex].authorName}
                  size="sm"
                />
                <div>
                  <p className="text-sm font-semibold text-white flex items-center gap-1">
                    {stories[activeStoryIndex].authorName}
                    {stories[activeStoryIndex].authorVerified && (
                      <VerifiedSeal size="sm" />
                    )}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    {formatRelativeTime(stories[activeStoryIndex].createdAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveStoryIndex(null)}
                aria-label="Fermer"
                className="w-10 h-10 rounded-full bg-black/40 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Prev / Next touch zones */}
            <button
              type="button"
              aria-label="Statut précédent"
              onClick={() =>
                setActiveStoryIndex((i) => (i !== null && i > 0 ? i - 1 : 0))
              }
              className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/35 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Statut suivant"
              onClick={() =>
                setActiveStoryIndex((i) =>
                  i !== null && i < stories.length - 1 ? i + 1 : null
                )
              }
              className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/35 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {stories[activeStoryIndex].mediaType !== 'text' &&
              stories[activeStoryIndex].caption && (
                <div className="absolute bottom-6 left-4 right-4 z-20 text-center">
                  <p className="text-sm text-white font-medium drop-shadow">
                    {stories[activeStoryIndex].caption}
                  </p>
                </div>
              )}
          </div>
        </div>
      )}

      {/* Story Composer Modal */}
      {showStoryComposer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={publishStory}
            className="w-full max-w-md rounded-3xl bg-[#07122B] border border-sky-400/25 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Nouveau statut 24h
              </h3>
              <button
                type="button"
                onClick={() => setShowStoryComposer(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              ref={storyFileRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleStoryFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => storyFileRef.current?.click()}
              className="w-full min-h-[120px] rounded-2xl border border-dashed border-sky-400/35 bg-[#040D24] flex flex-col items-center justify-center gap-2 text-sky-300 hover:border-[#00B8FF] overflow-hidden cursor-pointer"
            >
              {storyMediaUrl ? (
                storyMediaType === 'video' ? (
                  <video src={storyMediaUrl} className="max-h-48 w-full object-cover" />
                ) : (
                  <img
                    src={storyMediaUrl}
                    alt="Aperçu statut"
                    className="max-h-48 w-full object-cover"
                  />
                )
              ) : (
                <>
                  <ImageIcon className="w-6 h-6" />
                  <span className="text-xs">
                    Choisir une photo ou vidéo (optionnel)
                  </span>
                </>
              )}
            </button>

            <textarea
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              rows={2}
              placeholder="Partagez votre moment du jour..."
              className="w-full p-3 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
            />

            {!storyMediaUrl && (
              <div className="flex items-center gap-2">
                {STORY_GRADIENTS.map((grad, idx) => (
                  <button
                    key={grad}
                    type="button"
                    onClick={() => setStoryGradientIdx(idx)}
                    className={`w-8 h-8 rounded-full bg-gradient-to-br ${grad} cursor-pointer ${
                      storyGradientIdx === idx ? 'ring-2 ring-white' : ''
                    }`}
                  />
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={publishing}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-sm font-semibold cursor-pointer"
            >
              {publishing ? 'Publication...' : 'Publier le statut 24h'}
            </button>
          </form>
        </div>
      )}

      {/* Post / Reel Composer Modal */}
      {showPostComposer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={publishPost}
            className="w-full max-w-md rounded-3xl bg-[#07122B] border border-sky-400/25 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Publier sur VOXA
              </h3>
              <button
                type="button"
                onClick={() => setShowPostComposer(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#040D24]">
              <button
                type="button"
                onClick={() => setPostType('photo')}
                className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                  postType === 'photo'
                    ? 'bg-[#122D66] text-white'
                    : 'text-slate-400'
                }`}
              >
                Photo HD
              </button>
              <button
                type="button"
                onClick={() => setPostType('reel')}
                className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                  postType === 'reel'
                    ? 'bg-[#122D66] text-white'
                    : 'text-slate-400'
                }`}
              >
                Réel vertical
              </button>
            </div>

            <input
              ref={postFileRef}
              type="file"
              accept="image/*,video/*"
              onChange={handlePostFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => postFileRef.current?.click()}
              className="w-full min-h-[150px] rounded-2xl border border-dashed border-sky-400/35 bg-[#040D24] flex flex-col items-center justify-center gap-2 text-sky-300 hover:border-[#00B8FF] overflow-hidden cursor-pointer"
            >
              {postMediaUrl ? (
                isVideoDataUrl(postMediaUrl) ? (
                  <video src={postMediaUrl} className="max-h-52 w-full object-cover" controls />
                ) : (
                  <img
                    src={postMediaUrl}
                    alt="Aperçu publication"
                    className="max-h-52 w-full object-cover"
                  />
                )
              ) : (
                <>
                  <Film className="w-7 h-7" />
                  <span className="text-xs">Importer une photo HD ou une vidéo courte</span>
                </>
              )}
            </button>

            <input
              type="text"
              value={postLocation}
              onChange={(e) => setPostLocation(e.target.value)}
              placeholder="Lieu (ex. Conakry, Paris, Dakar)"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
            />

            <textarea
              value={postCaption}
              onChange={(e) => setPostCaption(e.target.value)}
              rows={2}
              placeholder="Écrire une légende..."
              className="w-full p-3 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
            />

            <button
              type="submit"
              disabled={publishing || !postMediaUrl}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#1D6BFF] to-[#00B8FF] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              {publishing ? 'Publication...' : 'Publier maintenant'}
            </button>
          </form>
        </div>
      )}

      {/* Comments Drawer */}
      {commentPost && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setCommentPostId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[80vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#07122B] border border-sky-400/25 overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-sky-400/12 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Commentaires ({commentPost.comments.length})
              </h3>
              <button
                type="button"
                onClick={() => setCommentPostId(null)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {commentPost.comments.length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-8">
                  Soyez le premier à commenter.
                </p>
              ) : (
                commentPost.comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5">
                    <VoxaAvatar src={c.authorAvatar} name={c.authorName} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">
                        {c.authorName}{' '}
                        <span className="font-normal text-slate-400 ml-1">
                          {formatRelativeTime(c.createdAt)}
                        </span>
                      </p>
                      <p className="text-sm text-slate-200 mt-0.5 break-words">
                        {c.text}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={submitComment}
              className="p-3 border-t border-sky-400/12 flex items-center gap-2"
            >
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Ajouter un commentaire..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#040D24] border border-sky-400/20 text-sm text-white focus:outline-none focus:border-[#00B8FF]"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#00B8FF] text-[#03091A] flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
