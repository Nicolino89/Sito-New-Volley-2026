import React, { useState, useEffect } from 'react';
import { 
  Instagram, 
  Plus, 
  Trash2, 
  Eye, 
  EyeOff, 
  ExternalLink, 
  RefreshCw, 
  Sparkles, 
  Check, 
  AlertCircle, 
  Copy, 
  Info,
  Calendar,
  Layers,
  Play,
  Upload,
  Pencil,
  Loader2,
  AlertTriangle,
  X
} from 'lucide-react';
import { 
  InstagramPost, 
  getInstagramPostsAll, 
  saveInstagramPost, 
  deleteInstagramPost, 
  toggleVisibilityInstagramPost,
  uploadBlobWithStatus
} from '../../../firebase-societa';
import { compressImage, IMAGE_PRESETS } from '../../../utils/imageCompressor';

interface TabInstagramProps {
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const TabInstagram: React.FC<TabInstagramProps> = ({ showToast }) => {
  const [posts, setPosts] = useState<InstagramPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalManualOpen, setModalManualOpen] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [previewImgError, setPreviewImgError] = useState(false);
  const [dateText, setDateText] = useState<string>('');

  // Form per inserimento/modifica manuale
  const [form, setForm] = useState({
    caption: '',
    media_url: '',
    media_type: 'IMAGE' as 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM',
    permalink: 'https://www.instagram.com/p/',
    timestamp: new Date().toISOString()
  });

  const isBase64Image = (url?: string) => !!url && url.startsWith('data:');

  const isEphemeralInstagramUrl = (url?: string) => {
    if (!url || url.startsWith('data:')) return false;
    const lower = url.toLowerCase();
    return (
      lower.includes('cdninstagram.com') ||
      lower.includes('fbcdn.net')
    ) && !lower.includes('firebasestorage');
  };

  const normalizeInstagramPermalink = (url?: string): string => {
    if (!url) return '';
    return url.trim().split('?')[0].split('#')[0].replace(/\/+$/, '').toLowerCase();
  };

  const isSpecificPostPermalink = (normalizedUrl: string): boolean => {
    return normalizedUrl.includes('/p/') || normalizedUrl.includes('/reel/') || normalizedUrl.includes('/tv/');
  };

  const duplicatePost = (() => {
    const norm = normalizeInstagramPermalink(form.permalink);
    if (!isSpecificPostPermalink(norm)) return undefined;
    return posts.find(p => p.id !== editingPostId && normalizeInstagramPermalink(p.permalink) === norm);
  })();

  const formatLocalInputDatetime = (iso?: string) => {
    try {
      const d = iso ? new Date(iso) : new Date();
      if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
      const offset = d.getTimezoneOffset() * 60000;
      return new Date(d.getTime() - offset).toISOString().slice(0, 16);
    } catch {
      return new Date().toISOString().slice(0, 16);
    }
  };

  const formatReadableDatetime = (iso?: string) => {
    return formatLocalInputDatetime(iso).replace('T', ' ');
  };

  const parseUserDatetimeToIso = (raw: string): string | null => {
    const clean = raw.trim();
    if (!clean) return null;
    // Supporta YYYY-MM-DD HH:mm (o YYYY-MM-DDTHH:mm o solo YYYY-MM-DD)
    const isoLike = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2}))?$/);
    if (isoLike) {
      const [, y, m, d, hh = '12', mm = '00'] = isoLike;
      const dt = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm));
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
    // Supporta DD/MM/YYYY HH:mm (o solo DD/MM/YYYY)
    const itLike = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\s,]+(\d{1,2}):(\d{1,2}))?$/);
    if (itLike) {
      const [, d, m, y, hh = '12', mm = '00'] = itLike;
      const dt = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm));
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
    return null;
  };

  const extractInstagramShortcode = (url?: string): string | null => {
    if (!url) return null;
    const match = url.match(/instagram\.com\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/i);
    return match ? match[1] : null;
  };

  const resetForm = () => {
    const nowIso = new Date().toISOString();
    setEditingPostId(null);
    setStorageWarning(null);
    setPreviewImgError(false);
    setDateText(formatReadableDatetime(nowIso));
    setForm({
      caption: '',
      media_url: '',
      media_type: 'IMAGE',
      permalink: 'https://www.instagram.com/p/',
      timestamp: nowIso
    });
  };

  const handleOpenCreateModal = () => {
    resetForm();
    setModalManualOpen(true);
  };

  const handleOpenEditModal = (post: InstagramPost) => {
    const ts = post.timestamp || post.data_creazione || new Date().toISOString();
    setEditingPostId(post.id);
    setStorageWarning(null);
    setPreviewImgError(false);
    setDateText(formatReadableDatetime(ts));
    setForm({
      caption: post.caption || '',
      media_url: post.media_url || post.thumbnail_url || '',
      media_type: (post.media_type as 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM') || 'IMAGE',
      permalink: post.permalink || 'https://www.instagram.com/newvolleyacademy/',
      timestamp: ts
    });
    setModalManualOpen(true);
  };

  const uploadImageFilePermanently = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast("Seleziona un file immagine valido (JPG, PNG, WebP)", "error");
      return;
    }
    try {
      setUploadingImage(true);
      setStorageWarning(null);
      setPreviewImgError(false);
      const { blob } = await compressImage(file, IMAGE_PRESETS.CAROSELLO);
      const res = await uploadBlobWithStatus(
        blob,
        `instagram_posts/manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.webp`
      );
      if (!res.url) {
        throw new Error(res.errorMessage || "Impossibile ottenere URL immagine");
      }
      setForm(prev => ({ ...prev, media_url: res.url }));
      if (res.storageUploaded) {
        showToast("Foto caricata su Firebase Storage!", "success");
      } else {
        const msg = `Firebase Storage non disponibile (${res.errorCode || 'permessi'}). Immagine convertita in Base64 locale (documento più pesante).`;
        setStorageWarning(msg);
        showToast("Attenzione: Storage non raggiungibile, usata copia Base64.", "error");
      }
    } catch (err: any) {
      console.error("Errore upload foto Instagram:", err);
      showToast("Errore durante il caricamento della foto: " + (err?.message || ''), "error");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await uploadImageFilePermanently(file);
    }
  };

  const handlePasteImage = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          await uploadImageFilePermanently(file);
          break;
        }
      }
    }
  };

  const loadPosts = async (bypassCache: boolean = true) => {
    setLoading(true);
    try {
      const data = await getInstagramPostsAll(true, undefined, bypassCache);
      setPosts(data);
    } catch (e: any) {
      console.error(e);
      showToast("Errore nel caricamento dei post Instagram: " + (e?.message || ''), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts(true);
  }, []);

  const handleToggleVisibility = async (id: string, currentVis: boolean) => {
    try {
      await toggleVisibilityInstagramPost(id, !currentVis);
      await loadPosts(true);
      showToast(currentVis ? "Post nascosto dal sito" : "Post reso visibile sul sito", "success");
    } catch (e: any) {
      showToast("Errore durante il cambio visibilità: " + (e?.message || ''), "error");
    }
  };

  const handleDeletePost = async (id: string) => {
    try {
      setDeletingId(id);
      await deleteInstagramPost(id);
      setConfirmDeleteId(null);
      await loadPosts(true);
      showToast("Post eliminato definitivamente dal database", "success");
    } catch (e: any) {
      console.error("Errore deleteInstagramPost:", e);
      showToast("Errore durante l'eliminazione: " + (e?.message || 'permessi insufficienti'), "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || uploadingImage) return;

    if (!form.media_url.trim()) {
      showToast("Inserisci o carica un'immagine di copertina", "error");
      return;
    }

    if (!editingPostId && duplicatePost) {
      showToast("Questo link Instagram è già presente nel database!", "error");
      return;
    }

    try {
      setIsSaving(true);
      const shortcode = extractInstagramShortcode(form.permalink);
      const targetId = editingPostId || (shortcode ? `ig_${shortcode}` : `manual_${Date.now()}`);
      const existingPost = editingPostId ? posts.find(p => p.id === editingPostId) : undefined;
      const parsedTimestamp = parseUserDatetimeToIso(dateText) || form.timestamp || new Date().toISOString();
      await saveInstagramPost({
        id: targetId,
        caption: form.caption.trim(),
        media_url: form.media_url.trim(),
        media_type: form.media_type,
        permalink: form.permalink.trim() || 'https://www.instagram.com/newvolleyacademy/',
        timestamp: parsedTimestamp,
        visibile: existingPost ? existingPost.visibile !== false : true
      });

      setModalManualOpen(false);
      resetForm();
      await loadPosts(true);
      showToast(editingPostId ? "Post Instagram aggiornato!" : "Post Instagram pubblicato subito in Homepage!", "success");
    } catch (e: any) {
      console.error("Errore salvataggio post Instagram:", e);
      showToast("Errore durante il salvataggio: " + (e?.message || 'verifica la connessione'), "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Box Introduttivo & Istruzioni Make.com */}
      <div className="bg-gradient-to-br from-[#161722] via-[#111218] to-black border border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-bl from-[#E1306C]/10 via-[#F77737]/10 to-transparent rounded-full blur-2xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl p-[2px] bg-gradient-to-tr from-[#FEDA75] via-[#FA7E1E] via-[#D62976] via-[#962FBF] to-[#4F5BD5] shrink-0 shadow-lg flex items-center justify-center">
              <div className="w-full h-full bg-zinc-950 rounded-[14px] flex items-center justify-center">
                <Instagram className="w-6 h-6 text-white" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#FFE600]">
                  Sincronizzazione Social
                </span>
                <span className="text-zinc-600">•</span>
                <span className="text-xs font-mono text-emerald-400 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Pubblicazione Diretta CMS
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-barlow font-black uppercase text-white mt-1">
                Feed Instagram Live
              </h2>
              <p className="text-xs sm:text-sm font-inter text-zinc-400 max-w-2xl mt-1 leading-relaxed">
                Gestisci i post mostrati in Homepage nella sezione "Dal Campo ai Social". Caricando la foto dal PC o con Ctrl+V il file viene salvato senza scadenza.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleOpenCreateModal}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-barlow font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer border border-zinc-700"
            >
              <Plus className="w-4 h-4 text-[#FFE600]" />
              <span>Aggiungi Manuale</span>
            </button>

            <button
              onClick={() => loadPosts(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFE600] hover:bg-[#ebd400] text-zinc-950 font-barlow font-black text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Ricarica Feed</span>
            </button>
          </div>
        </div>

        {/* Guida Rapida */}
        <div className="mt-6 pt-5 border-t border-zinc-800/80 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-inter text-zinc-300">
          <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-1">
            <span className="font-mono text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Passo 1</span>
            <p className="font-semibold text-white">Copia / Salva Foto</p>
            <p className="text-zinc-400 text-[11px]">Da Instagram web o grafica originale, usa <strong>Copia immagine</strong> o salva il file su PC (evita di incollare solo il link CDN).</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-1">
            <span className="font-mono text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Passo 2</span>
            <p className="font-semibold text-white">Carica nel Modale</p>
            <p className="text-zinc-400 text-[11px]">Premi <strong>Aggiungi Manuale</strong> e carica il file (o <strong>Ctrl+V</strong>) su <code className="text-[#FFE600] font-mono">instagram_posts</code>.</p>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-1">
            <span className="font-mono text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Passo 3</span>
            <p className="font-semibold text-white">Subito in Homepage</p>
            <p className="text-zinc-400 text-[11px]">Il post appare immediatamente in Homepage con foto e modale "Leggi tutto" per la didascalia intera.</p>
          </div>
        </div>
      </div>

      {/* Elenco Post Instagram */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-barlow font-bold text-lg uppercase tracking-wider text-white flex items-center gap-2">
            <span>Post nel Database</span>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-400">
              {posts.length}
            </span>
          </h3>
          <span className="text-xs font-mono text-zinc-500">
            {posts.filter(p => p.visibile !== false).length} visibili sul sito
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
            {[1, 2, 3].map(n => (
              <div key={n} className="h-64 bg-zinc-900 rounded-2xl border border-zinc-800" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-12 bg-zinc-950/60 border border-zinc-800 rounded-2xl">
            <Instagram className="w-10 h-10 text-zinc-600 mx-auto mb-2" />
            <p className="text-zinc-400 font-barlow font-bold uppercase text-sm">Nessun post Instagram registrato</p>
            <p className="text-zinc-600 text-xs mt-1">Puoi collegare Make.com oppure inserire un post manuale</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {posts.map(post => {
              const isVisibile = post.visibile !== false;
              const isVideo = post.media_type === 'VIDEO';
              const isCarousel = post.media_type === 'CAROUSEL_ALBUM';

              return (
                <div 
                  key={post.id} 
                  className={`bg-zinc-900/90 border rounded-2xl overflow-hidden transition-all flex flex-col ${
                    isVisibile ? 'border-zinc-800 hover:border-zinc-700' : 'border-red-900/40 opacity-60'
                  }`}
                >
                  {/* Foto Post */}
                  <div className="relative aspect-video sm:aspect-square w-full bg-zinc-950 overflow-hidden">
                    <img 
                      src={post.media_url || post.thumbnail_url} 
                      alt="Instagram Post" 
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />

                    {/* Badge tipo */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-white font-mono text-[10px] font-bold border border-white/10 flex items-center gap-1">
                        {isVideo && <Play className="w-2.5 h-2.5 fill-white" />}
                        {isCarousel && <Layers className="w-2.5 h-2.5" />}
                        {!isVideo && !isCarousel && <Instagram className="w-2.5 h-2.5 text-[#F77737]" />}
                        <span>{post.media_type || 'FOTO'}</span>
                      </span>
                    </div>

                    {/* Badge Visibilità + Avvisi URL temporaneo / Base64 */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      {isEphemeralInstagramUrl(post.media_url || post.thumbnail_url) && (
                        <span
                          className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border bg-amber-500/20 text-amber-300 border-amber-500/40 flex items-center gap-1"
                          title="URL CDN Instagram temporaneo: modifica e carica la foto da PC per renderla permanente"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span>LINK SCADE</span>
                        </span>
                      )}
                      {isBase64Image(post.media_url || post.thumbnail_url) && (
                        <span
                          className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border bg-orange-500/20 text-orange-300 border-orange-500/40 flex items-center gap-1"
                          title="Immagine salvata come Base64 nel documento Firestore invece che su Firebase Storage"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          <span>BASE64</span>
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border ${
                        isVisibile 
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' 
                          : 'bg-red-500/20 text-red-400 border-red-500/40'
                      }`}>
                        {isVisibile ? 'ONLINE' : 'NASCOSTO'}
                      </span>
                    </div>
                  </div>

                  {/* Testo Caption */}
                  <div className="p-4 flex flex-col justify-between flex-1 space-y-3">
                    <div>
                      <p className="text-xs font-inter text-zinc-300 line-clamp-3 leading-relaxed">
                        {post.caption || <span className="text-zinc-600 italic">Nessuna didascalia</span>}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500 mt-2 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>{new Date(post.timestamp || post.data_creazione || Date.now()).toLocaleString('it-IT')}</span>
                      </p>
                    </div>

                    {/* Azioni Admin */}
                    <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
                      <a
                        href={post.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono text-zinc-400 hover:text-white flex items-center gap-1 transition-colors"
                        title="Apri su Instagram"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#F77737]" />
                        <span>Vedi su IG</span>
                      </a>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(post)}
                          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-400 border border-zinc-700 text-xs transition-colors cursor-pointer"
                          title="Modifica post / carica foto permanente"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleVisibility(post.id, isVisibile)}
                          className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                            isVisibile
                              ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          }`}
                          title={isVisibile ? "Nascondi dal sito" : "Mostra sul sito"}
                        >
                          {isVisibile ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>

                        {confirmDeleteId === post.id ? (
                          <div className="flex items-center gap-1 bg-red-950/90 border border-red-500/40 rounded-lg px-1.5 py-0.5">
                            <span className="text-[10px] font-mono text-red-200 font-bold px-1">Eliminare?</span>
                            <button
                              type="button"
                              disabled={deletingId === post.id}
                              onClick={() => handleDeletePost(post.id)}
                              className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-[10px] font-bold uppercase cursor-pointer"
                            >
                              {deletingId === post.id ? '...' : 'Sì'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === post.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-bold uppercase cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(post.id)}
                            className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs transition-colors cursor-pointer"
                            title="Elimina dal database"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Inserimento / Modifica Manuale */}
      {modalManualOpen && (
        <div
          onPaste={handlePasteImage}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn overflow-y-auto"
        >
          <div className="bg-[#12131A] border border-zinc-800 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl relative my-auto">
            <h3 className="text-lg font-barlow font-black uppercase text-white mb-1 flex items-center gap-2">
              <Instagram className="w-5 h-5 text-[#F77737]" />
              <span>{editingPostId ? 'Modifica Post Instagram' : 'Aggiungi Post Instagram Manuale'}</span>
            </h3>
            <p className="text-xs font-inter text-zinc-400 mb-5">
              Carica la foto salvata dal PC (o incollala con <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-200 font-mono text-[10px]">Ctrl+V</kbd>): verrà salvata in modo permanente e non scadrà mai.
            </p>

            <form onSubmit={handleSaveManual} className="space-y-4">
              {/* Upload foto permanente da PC / Incolla */}
              <div className="space-y-2">
                <label className="block text-xs font-mono uppercase text-zinc-400 font-bold">
                  Immagine / Copertina Permanente *
                </label>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed transition-colors cursor-pointer text-xs font-barlow font-bold uppercase tracking-wider ${
                    uploadingImage
                      ? 'bg-zinc-900 border-amber-500/50 text-amber-400 cursor-wait'
                      : 'bg-zinc-900/80 hover:bg-zinc-800 border-[#FFE600]/50 text-[#FFE600]'
                  }`}>
                    {uploadingImage ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Salvataggio permanente...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>Carica Foto da PC (o premi Ctrl+V)</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                {form.media_url && (
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
                    <img
                      src={form.media_url}
                      alt="Anteprima"
                      onLoad={() => setPreviewImgError(false)}
                      onError={() => setPreviewImgError(true)}
                      className="w-14 h-14 rounded-lg object-cover bg-black shrink-0 border border-zinc-700"
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`text-[11px] font-mono font-bold truncate ${
                        previewImgError
                          ? 'text-red-400'
                          : isEphemeralInstagramUrl(form.media_url) || isBase64Image(form.media_url)
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}>
                        {previewImgError
                          ? '❌ Immagine non caricabile'
                          : isEphemeralInstagramUrl(form.media_url)
                            ? '⚠️ Link temporaneo IG'
                            : isBase64Image(form.media_url)
                              ? '⚠️ Salvata in Base64 (non su Storage)'
                              : '✓ URL Firebase Storage / HTTPS permanente'}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500 truncate">{form.media_url.slice(0, 65)}...</p>
                    </div>
                  </div>
                )}

                {storageWarning && (
                  <div className="p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/30 text-[11px] text-orange-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                    <span>{storageWarning}</span>
                  </div>
                )}

                {isEphemeralInstagramUrl(form.media_url) && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Questo link CDN di Instagram scadrà entro 24–48 ore. Salva la foto sul PC (o copiala e premi <strong>Ctrl+V</strong>) e usa il pulsante qui sopra per renderla permanente.
                    </span>
                  </div>
                )}

                <input
                  type="text"
                  required
                  placeholder="Oppure incolla un URL immagine diretto (https://...)"
                  value={form.media_url}
                  onChange={e => {
                    setPreviewImgError(false);
                    setStorageWarning(null);
                    setForm(prev => ({ ...prev, media_url: e.target.value }));
                  }}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#FFE600]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-zinc-400 mb-1.5 font-bold">
                  Link Diretto Post Instagram
                </label>
                <input
                  type="url"
                  placeholder="https://www.instagram.com/p/..."
                  value={form.permalink}
                  onChange={e => setForm(prev => ({ ...prev, permalink: e.target.value }))}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFE600]"
                />
                {duplicatePost && (
                  <div className="mt-2 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-[11px] text-red-200 flex items-center justify-between gap-2">
                    <span>
                      ⚠️ Esiste già un post con questo link Instagram nel database.
                    </span>
                    {!editingPostId && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(duplicatePost)}
                        className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 font-bold text-[10px] uppercase shrink-0 cursor-pointer"
                      >
                        Modifica esistente
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono uppercase text-zinc-400 mb-1.5 font-bold">
                    Tipologia Media
                  </label>
                  <select
                    value={form.media_type}
                    onChange={e => setForm(prev => ({ ...prev, media_type: e.target.value as any }))}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFE600]"
                  >
                    <option value="IMAGE">Foto Singola</option>
                    <option value="VIDEO">Reel / Video</option>
                    <option value="CAROUSEL_ALBUM">Album / Carosello</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-zinc-400 mb-1.5 font-bold">
                    Data Pubblicazione
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="YYYY-MM-DD HH:mm (o GG/MM/AAAA HH:mm)"
                      value={dateText}
                      onChange={e => {
                        const raw = e.target.value;
                        setDateText(raw);
                        const iso = parseUserDatetimeToIso(raw);
                        if (iso) {
                          setForm(prev => ({ ...prev, timestamp: iso }));
                        }
                      }}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#FFE600]"
                    />
                    <input
                      type="datetime-local"
                      aria-label="Selettore calendario data pubblicazione"
                      value={formatLocalInputDatetime(form.timestamp)}
                      onChange={e => {
                        const val = e.target.value;
                        if (!val) return;
                        const parsed = new Date(val);
                        if (!Number.isNaN(parsed.getTime())) {
                          const iso = parsed.toISOString();
                          setForm(prev => ({ ...prev, timestamp: iso }));
                          setDateText(formatReadableDatetime(iso));
                        }
                      }}
                      className="w-10 shrink-0 bg-zinc-900 border border-zinc-800 rounded-xl px-2 py-2.5 text-xs text-white focus:outline-none focus:border-[#FFE600] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-zinc-400 mb-1.5 font-bold">
                  Didascalia / Testo del Post
                </label>
                <textarea
                  rows={3}
                  placeholder="Scrivi o incolla il testo con gli hashtag..."
                  value={form.caption}
                  onChange={e => setForm(prev => ({ ...prev, caption: e.target.value }))}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFE600]"
                />
              </div>

              {/* Anteprima Card in Homepage */}
              {(form.media_url || form.caption) && (
                <div className="p-3 rounded-2xl bg-zinc-950/90 border border-zinc-800 space-y-2">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 font-bold block">
                    Anteprima Card Homepage
                  </span>
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 shrink-0 flex items-center justify-center">
                      {form.media_url && !previewImgError ? (
                        <img src={form.media_url} alt="Anteprima card" className="w-full h-full object-cover" />
                      ) : (
                        <Instagram className="w-5 h-5 text-zinc-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-inter text-zinc-300 line-clamp-3 leading-relaxed">
                        {form.caption || <span className="text-zinc-600 italic">Nessuna didascalia</span>}
                      </p>
                      <span className="text-[10px] font-mono text-[#FFE600] font-bold block">
                        @newvolleyacademy • {new Date(form.timestamp).toLocaleDateString('it-IT')}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    setModalManualOpen(false);
                    resetForm();
                  }}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-300 font-barlow font-bold text-xs uppercase cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={uploadingImage || isSaving || (!editingPostId && !!duplicatePost)}
                  className="px-5 py-2 rounded-xl bg-[#FFE600] hover:bg-[#ebd400] disabled:opacity-50 text-zinc-950 font-barlow font-black text-xs uppercase tracking-wider cursor-pointer shadow-md inline-flex items-center gap-2"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSaving
                      ? 'Salvataggio...'
                      : editingPostId
                        ? 'Salva Modifiche'
                        : 'Salva nel Feed'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TabInstagram;
