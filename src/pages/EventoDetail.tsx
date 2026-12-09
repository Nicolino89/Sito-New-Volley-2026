import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { 
  Calendar, 
  MapPin, 
  Users, 
  Award, 
  ArrowLeft, 
  Download, 
  ExternalLink, 
  MessageCircle, 
  Share2, 
  CheckCircle2, 
  Clock, 
  ShieldCheck, 
  FileText, 
  Sparkles,
  Phone,
  Mail,
  Sun,
  Trophy,
  Check,
  Camera,
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Maximize2,
  X,
  Tag,
  XCircle,
  HelpCircle,
  Info
} from 'lucide-react';
import { getAllPosterImages, getPromoStatus } from '../utils/promoUtils';
import { 
  db, 
  isDemoMode, 
  EventoCampTorneo, 
  mapToUnifiedEvento, 
  getCampTorneiAll,
  openPdfDocument,
  downloadPdfDocument,
  resolveEventMedia
} from '../firebase-societa';
import { StoricoCarousel } from './CampTornei';

interface EventoDetailProps {
  societaInfo?: any;
  eventId?: string;
}

export default function EventoDetail({ societaInfo, eventId }: EventoDetailProps) {
  const { id: routeId } = useParams<{ id: string }>();
  const location = useLocation();
  const rawId = eventId || routeId || (
    location.pathname.startsWith('/camp-tornei/') 
      ? location.pathname.split('/camp-tornei/')[1] 
      : location.pathname.startsWith('/eventi/') 
        ? location.pathname.split('/eventi/')[1] 
        : undefined
  );
  const id = rawId ? decodeURIComponent(rawId.split('?')[0].split('#')[0]) : undefined;
  const navigate = useNavigate();

  const [evento, setEvento] = useState<EventoCampTorneo | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activePosterIdx, setActivePosterIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [waTopic, setWaTopic] = useState<string>('Info generali e disponibilità posti');
  const [waAtleta, setWaAtleta] = useState<string>('');
  const [pastEditionPhotos, setPastEditionPhotos] = useState<string[]>([]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setActivePosterIdx(0);
    setLightboxOpen(false);
  }, [id]);

  useEffect(() => {
    if (!evento?.promo?.attiva || !evento?.promo?.scadenzaData) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [evento?.promo?.attiva, evento?.promo?.scadenzaData]);

  useEffect(() => {
    if (!id) {
      navigate('/camp-tornei');
      return;
    }

    const loadEvent = async () => {
      setLoading(true);
      try {
        let loadedEvento: EventoCampTorneo | null = null;

        // 1. Try Firestore direct get
        if (!isDemoMode && db) {
          const docRef = doc(db, 'eventi_camp_tornei', id);
          const snap = await getDoc(docRef);
          if (snap.exists()) {
            const mapped = mapToUnifiedEvento(snap.data(), snap.id);
            loadedEvento = await resolveEventMedia(mapped);
          }
        }

        // 2. Fallback to all list & collect past edition photos
        const all = await getCampTorneiAll();
        if (!loadedEvento) {
          const found = all.find(e => e.id === id || e.titolo.toLowerCase().replace(/\s+/g, '-') === id.toLowerCase());
          if (found) {
            loadedEvento = await resolveEventMedia(found);
          } else if (!isDemoMode && db) {
            const ref = collection(db, 'eventi_camp_tornei');
            const snapAll = await getDocs(ref);
            let match: EventoCampTorneo | null = null;
            snapAll.forEach(d => {
              if (d.id === id) {
                match = mapToUnifiedEvento(d.data(), d.id);
              }
            });
            if (match) {
              loadedEvento = await resolveEventMedia(match);
            }
          }
        }

        if (loadedEvento) {
          setEvento(loadedEvento);
          document.title = `${loadedEvento.titolo} | New Volley Academy`;

          // Raccogli eventuali foto da edizioni concluse dello stesso tipo (o altre edizioni storiche)
          const sameTypeArchived = all
            .filter(e => e.id !== loadedEvento!.id && e.stato === 'CONCLUSO' && e.tipo === loadedEvento!.tipo)
            .flatMap(e => (e.fotoGallery && e.fotoGallery.length > 0 ? e.fotoGallery : (e.archivio?.foto || [])));
          const anyArchived = sameTypeArchived.length > 0
            ? sameTypeArchived
            : all
                .filter(e => e.id !== loadedEvento!.id && e.stato === 'CONCLUSO')
                .flatMap(e => (e.fotoGallery && e.fotoGallery.length > 0 ? e.fotoGallery : (e.archivio?.foto || [])));
          setPastEditionPhotos(Array.from(new Set(anyArchived.filter(Boolean))));
        }
      } catch (err) {
        console.error("Errore caricamento evento:", err);
      } finally {
        setLoading(false);
      }
    };

    loadEvent();
  }, [id, navigate]);

  const handleShare = () => {
    const url = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    }
  };

  const telefono = societaInfo?.contatti?.telefono || '+39 347 1234567';
  const whatsappNumber = telefono.replace(/[^0-9]/g, '');

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 py-24">
        <div className="w-12 h-12 border-4 border-[#FFE600] border-t-transparent rounded-full animate-spin" />
        <p className="font-mono text-sm uppercase tracking-wider text-zinc-400">Caricamento scheda evento...</p>
      </div>
    );
  }

  if (!evento) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-16 h-16 bg-zinc-900 border border-zinc-800 rounded-full flex items-center justify-center mx-auto text-2xl">
          🏐
        </div>
        <h2 className="text-3xl font-black font-barlow uppercase tracking-tight text-zinc-900">
          Evento Non Trovato
        </h2>
        <p className="text-zinc-600 text-sm font-inter max-w-md mx-auto">
          L'evento che stai cercando non è più disponibile, le date sono terminate oppure il link non è corretto.
        </p>
        <button
          onClick={() => navigate('/camp-tornei')}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FFE600] text-zinc-950 font-bold font-barlow uppercase text-sm shadow-md hover:bg-yellow-400 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>TORNA A TUTTI I CAMP & TORNEI</span>
        </button>
      </div>
    );
  }

  const isGolee = evento.linkIscrizione?.toLowerCase().includes('golee');
  const posterImages = getAllPosterImages(evento);
  const safePosterIdx = posterImages.length > 0 ? Math.min(activePosterIdx, posterImages.length - 1) : 0;
  const activePoster = posterImages[safePosterIdx] || '';
  const promoStatus = getPromoStatus(evento.promo, nowMs);
  const photosList = evento.fotoGallery || evento.archivio?.foto || [];
  const cosaInclusoList = evento.camp?.cosaCOffriamo || [];
  const cosaNonInclusoList = (evento.cosaNonIncluso && evento.cosaNonIncluso.length > 0)
    ? evento.cosaNonIncluso
    : (evento.camp?.cosaNonIncluso || []);
  const customWaMessage = `Ciao! Vorrei informazioni sull'evento "${evento.titolo}" (New Volley Academy).\nArgomento: ${waTopic}${waAtleta.trim() ? `\nAtleta: ${waAtleta.trim()}` : ''}`;

  return (
    <div className="w-full bg-[#f8f8f5] text-zinc-900 min-h-screen pb-20">
      
      {/* TOP SUB-HEADER & BREADCRUMBS */}
      <div className="bg-zinc-950 text-zinc-400 border-b border-zinc-850 py-3.5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <Link
            to="/camp-tornei"
            className="inline-flex items-center gap-2 text-zinc-300 hover:text-[#FFE600] transition-colors font-bold uppercase tracking-wider"
          >
            <ArrowLeft className="w-4 h-4 text-[#FFE600]" />
            <span>Tutti i Camp & Tornei</span>
          </Link>

          <div className="flex items-center gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Guarda "${evento.titolo}" — New Volley Academy Forlì: ${window.location.href}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] border border-[#25D366]/30 transition-all cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Invia su WhatsApp</span>
            </a>
            <button
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 transition-all cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400 font-bold">Link Copiato!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-[#FFE600]" />
                  <span>Condividi Scheda</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* HERO BANNER DELL'EVENTO */}
      <section className="relative w-full bg-zinc-950 text-white overflow-hidden py-10 sm:py-16 border-b border-zinc-850">
        <div className="absolute inset-0 z-0 opacity-20 pointer-events-none">
          <div className="w-full h-full bg-[radial-gradient(circle_at_top_right,rgba(255,230,0,0.25),transparent_60%)]" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3.5 py-1 rounded-md bg-[#FFE600] text-zinc-950 text-xs font-black font-mono uppercase tracking-wider shadow-sm">
                {evento.tipo === 'CAMP' ? '☀️ SUMMER CAMP' : evento.tipo === 'TORNEO' ? '🏆 TORNEO UFFICIALE' : '📅 EVENTO SPECIALE'}
              </span>
              {evento.sottotitolo && (
                <span className="px-3 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-mono font-bold">
                  {evento.sottotitolo}
                </span>
              )}
              {evento.visibilitaIscrizioni === 'APERTE' && (
                <span className="px-3 py-1 rounded-md bg-emerald-950 border border-emerald-500/40 text-emerald-400 text-xs font-mono font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>ISCRIZIONI APERTE</span>
                </span>
              )}
              {promoStatus.isValidNow && (
                <span className="px-3 py-1 rounded-md bg-amber-500/20 border border-amber-400/50 text-[#FFE600] text-xs font-mono font-bold flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  <span>{evento.promo?.titolo || 'PROMO ATTIVA'}</span>
                </span>
              )}
            </div>

            {/* Titolo Principale */}
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black font-barlow uppercase tracking-tight text-white leading-[0.95] drop-shadow-md">
              {evento.titolo}
            </h1>

            {/* Quick Info Bar */}
            <div className="pt-2 flex flex-wrap items-center gap-y-2 gap-x-4 text-xs sm:text-sm text-zinc-300 font-inter">
              <div className="flex items-center gap-2 bg-zinc-900/90 px-3.5 py-1.5 rounded-xl border border-zinc-800">
                <Calendar className="w-4 h-4 text-[#FFE600]" />
                <span className="font-mono font-bold text-white">{evento.dataPeriodo}</span>
              </div>
              <div className="flex items-center gap-2 bg-zinc-900/90 px-3.5 py-1.5 rounded-xl border border-zinc-800">
                <MapPin className="w-4 h-4 text-[#FFE600]" />
                <span className="font-medium">{evento.location}</span>
              </div>
              {evento.targetEta && (
                <div className="flex items-center gap-2 bg-zinc-900/90 px-3.5 py-1.5 rounded-xl border border-zinc-800">
                  <Users className="w-4 h-4 text-[#FFE600]" />
                  <span className="font-medium">{evento.targetEta}</span>
                </div>
              )}
            </div>

          </div>
        </div>
      </section>

      {/* CONTENUTO PRINCIPALE A 2 COLONNE */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 relative z-20">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          
          {/* COLONNA SINISTRA (CONTENUTO ESTESO - 2/3) */}
          <div className="lg:col-span-2 space-y-8">
            
            {/* GALLERIA LOCANDINE (PRINCIPALE + EXTRA + ZOOM LIGHTBOX) */}
            {posterImages.length > 0 ? (
              <div className="space-y-3">
                <div 
                  onClick={() => setLightboxOpen(true)}
                  className="group relative w-full rounded-3xl overflow-hidden shadow-md border border-zinc-800 bg-zinc-950 flex items-center justify-center transition-all cursor-zoom-in"
                  style={{ 
                    height: `${evento.locandinaAltezza || 480}px`,
                    maxHeight: '650px'
                  }}
                >
                  {/* Sfondo sfumato d'atmosfera */}
                  <img 
                    src={activePoster} 
                    alt="" 
                    aria-hidden="true" 
                    className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-35 scale-110 pointer-events-none"
                  />
                  {/* Locandina attiva */}
                  <img 
                    src={activePoster} 
                    alt={`${evento.titolo} - Locandina ${safePosterIdx + 1}`} 
                    className={`relative z-10 w-full h-full shadow-2xl transition-all duration-300 ${
                      evento.locandinaFit === 'cover' ? 'object-cover' : 'object-contain'
                    }`}
                    style={{
                      objectPosition: `${evento.locandinaPositionX ?? 50}% ${evento.locandinaPositionY ?? 50}%`
                    }}
                  />

                  {/* Pulsante Ingrandisci */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxOpen(true);
                    }}
                    className="absolute bottom-4 right-4 z-20 bg-black/80 hover:bg-[#FFE600] text-white hover:text-zinc-950 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/15 text-xs font-mono font-bold flex items-center gap-1.5 shadow-lg transition-all cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Ingrandisci</span>
                  </button>

                  {/* Frecce navigazione se ci sono più locandine */}
                  {posterImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePosterIdx((prev) => (prev - 1 + posterImages.length) % posterImages.length);
                        }}
                        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 bg-black/80 hover:bg-[#FFE600] text-white hover:text-zinc-950 p-3 rounded-full border border-white/20 shadow-xl transition-all cursor-pointer"
                        aria-label="Locandina precedente"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePosterIdx((prev) => (prev + 1) % posterImages.length);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 bg-black/80 hover:bg-[#FFE600] text-white hover:text-zinc-950 p-3 rounded-full border border-white/20 shadow-xl transition-all cursor-pointer"
                        aria-label="Locandina successiva"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                      <div className="absolute top-4 right-4 z-20 bg-black/80 backdrop-blur-md text-white px-3 py-1 rounded-full text-xs font-mono font-bold border border-white/15">
                        Locandina {safePosterIdx + 1} / {posterImages.length}
                      </div>
                    </>
                  )}
                </div>

                {/* Strip di miniature cliccabili per scorrere le locandine */}
                {posterImages.length > 1 && (
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {posterImages.map((imgUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActivePosterIdx(idx)}
                        className={`relative h-20 w-16 sm:h-24 sm:w-20 rounded-xl overflow-hidden bg-zinc-950 border-2 transition-all shrink-0 cursor-pointer ${
                          idx === safePosterIdx
                            ? 'border-[#FFE600] ring-2 ring-[#FFE600]/40 scale-[1.03]'
                            : 'border-slate-300 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img src={imgUrl} alt={`Anteprima ${idx + 1}`} className="w-full h-full object-contain" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-gradient-to-br from-zinc-900 via-zinc-950 to-black rounded-3xl p-8 sm:p-12 text-center text-white border border-zinc-800 shadow-md relative overflow-hidden">
                <div className="absolute -top-12 -right-12 w-64 h-64 rounded-full bg-[#FFE600]/10 blur-3xl pointer-events-none" />
                <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-700 flex items-center justify-center text-3xl mx-auto mb-3 shadow-inner">
                  {evento.tipo === 'CAMP' ? '☀️' : evento.tipo === 'TORNEO' ? '🏆' : '🏐'}
                </div>
                <h3 className="text-2xl sm:text-3xl font-black font-barlow uppercase tracking-wider text-white">
                  {evento.titolo}
                </h3>
                <p className="text-xs font-mono font-bold tracking-widest text-[#FFE600] uppercase mt-1">
                  NEW VOLLEY ACADEMY FORLÌ
                </p>
              </div>
            )}

            {/* PROMOZIONE A TEMPO IN EVIDENZA (SE ATTIVA) */}
            {promoStatus.enabled && evento.promo && (
              <div className={`rounded-3xl p-6 sm:p-7 border shadow-md space-y-4 ${
                promoStatus.isValidNow
                  ? 'bg-gradient-to-br from-zinc-950 via-zinc-900 to-black text-white border-[#FFE600]/60'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className={`px-3 py-1 rounded-lg text-xs font-black font-mono uppercase tracking-wider ${
                      promoStatus.isValidNow ? 'bg-[#FFE600] text-zinc-950' : 'bg-slate-300 text-slate-700'
                    }`}>
                      {promoStatus.isValidNow ? '🔥 OFFERTA A TEMPO' : '⏰ PROMO TERMINATA'}
                    </span>
                    {evento.promo.titolo && (
                      <h3 className="text-lg sm:text-xl font-black font-barlow uppercase tracking-wide">
                        {evento.promo.titolo}
                      </h3>
                    )}
                  </div>

                  {promoStatus.isValidNow && evento.promo.prezzoScontato && (
                    <div className="flex items-baseline gap-2.5">
                      {evento.promo.prezzoOriginale && (
                        <span className="text-sm font-mono text-zinc-400 line-through">
                          {evento.promo.prezzoOriginale}
                        </span>
                      )}
                      <span className="text-xl sm:text-2xl font-black font-barlow text-[#FFE600]">
                        {evento.promo.prezzoScontato}
                      </span>
                    </div>
                  )}
                </div>

                {evento.promo.descrizione && (
                  <p className={`text-sm font-inter leading-relaxed ${promoStatus.isValidNow ? 'text-zinc-200' : 'text-slate-500'}`}>
                    {evento.promo.descrizione}
                  </p>
                )}

                {promoStatus.isValidNow && evento.promo.scadenzaData && (
                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-mono text-amber-300 font-bold">
                      {promoStatus.deadlineLabel}
                    </span>
                    <div className="flex items-center gap-2 font-mono">
                      {[
                        { val: promoStatus.daysLeft, label: 'GG' },
                        { val: promoStatus.hoursLeft, label: 'HH' },
                        { val: promoStatus.minutesLeft, label: 'MM' },
                        { val: promoStatus.secondsLeft, label: 'SS' }
                      ].map((unit, i) => (
                        <div key={i} className="bg-zinc-900 border border-[#FFE600]/30 rounded-xl px-2.5 py-1.5 text-center min-w-[46px]">
                          <span className="block text-base sm:text-lg font-black text-[#FFE600] leading-none">
                            {String(unit.val).padStart(2, '0')}
                          </span>
                          <span className="block text-[9px] text-zinc-400 font-bold mt-0.5">{unit.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PRESENTAZIONE ESTESA + DETTAGLI CHIAVE */}
            <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-slate-200 space-y-6">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                <span className="w-2.5 h-6 bg-[#FFE600] rounded-sm shadow-sm" />
                <h2 className="text-xl sm:text-2xl font-black font-barlow uppercase tracking-tight text-slate-950">
                  Presentazione & Dettagli
                </h2>
              </div>

              <div className="text-slate-700 text-sm sm:text-base leading-relaxed whitespace-pre-line font-inter space-y-4">
                {evento.descrizione}
              </div>

              {(evento.targetEta || evento.orariInfo || evento.noteInfo) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-100">
                  {evento.targetEta && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                      <span className="text-[10px] font-mono font-bold uppercase text-amber-600 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> Età / Target
                      </span>
                      <p className="text-xs sm:text-sm font-semibold text-slate-800">{evento.targetEta}</p>
                    </div>
                  )}
                  {evento.orariInfo && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                      <span className="text-[10px] font-mono font-bold uppercase text-amber-600 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Orari & Organizzazione
                      </span>
                      <p className="text-xs sm:text-sm font-semibold text-slate-800">{evento.orariInfo}</p>
                    </div>
                  )}
                  {evento.noteInfo && (
                    <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1 sm:col-span-2">
                      <span className="text-[10px] font-mono font-bold uppercase text-amber-700 flex items-center gap-1">
                        <Info className="w-3.5 h-3.5" /> Note Utili & Documenti
                      </span>
                      <p className="text-xs sm:text-sm text-slate-800">{evento.noteInfo}</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* COSA È INCLUSO & COSA NON È INCLUSO NELLA QUOTA */}
            {(cosaInclusoList.length > 0 || cosaNonInclusoList.length > 0) && (
              <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-slate-200 space-y-6">
                <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                  <span className="w-2.5 h-6 bg-[#FFE600] rounded-sm shadow-sm" />
                  <h3 className="text-xl sm:text-2xl font-black font-barlow uppercase tracking-tight text-slate-950">
                    Dettaglio Quota: Incluso & Escluso
                  </h3>
                </div>

                {cosaInclusoList.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-mono font-black uppercase tracking-wider text-emerald-700">
                      ✅ Cosa è Incluso
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {cosaInclusoList.map((item, idx) => (
                        <div 
                          key={idx}
                          className="flex items-start gap-3 p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200/70"
                        >
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                          <span className="text-sm font-medium text-slate-800 font-inter">{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {cosaNonInclusoList.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h4 className="text-xs font-mono font-black uppercase tracking-wider text-rose-700">
                      ❌ Cosa NON è Incluso
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {cosaNonInclusoList.map((item, idx) => (
                        <div 
                          key={idx}
                          className="flex items-start gap-3 p-3.5 rounded-2xl bg-rose-50/50 border border-rose-200/70"
                        >
                          <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                          <span className="text-sm font-medium text-slate-800 font-inter">{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PROGRAMMA / GIORNATA TIPO */}
            {evento.programmaGiornata && evento.programmaGiornata.length > 0 && (
              <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-slate-200 space-y-5">
                <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                  <span className="w-2.5 h-6 bg-[#FFE600] rounded-sm shadow-sm" />
                  <h3 className="text-xl sm:text-2xl font-black font-barlow uppercase tracking-tight text-slate-950">
                    Programma & Giornata Tipo
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {evento.programmaGiornata.map((tappa, idx) => (
                    <div key={idx} className="flex items-center gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                      <span className="px-3 py-1 rounded-xl bg-zinc-950 text-[#FFE600] font-mono font-bold text-xs shrink-0">
                        {tappa.orario}
                      </span>
                      <span className="text-sm font-medium text-slate-800 font-inter">
                        {tappa.attivita}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STAFF TECNICO & DOCENTI */}
            {(evento.camp?.staffTecnico || evento.camp?.staffDettaglio) && (
              <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-slate-200 space-y-4">
                <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                  <span className="w-2.5 h-6 bg-[#FFE600] rounded-sm shadow-sm" />
                  <h3 className="text-xl sm:text-2xl font-black font-barlow uppercase tracking-tight text-slate-950">
                    Staff Tecnico & Istruttori
                  </h3>
                </div>

                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-amber-500" />
                    <strong className="text-base font-bold text-slate-900 font-barlow uppercase tracking-wide">
                      {evento.camp.staffTecnico}
                    </strong>
                  </div>
                  {evento.camp.staffDettaglio && (
                    <p className="text-xs sm:text-sm text-slate-600 font-inter leading-relaxed pl-7">
                      {evento.camp.staffDettaglio}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* LOCATION & STRUTTURA */}
            <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-slate-200 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-6 bg-[#FFE600] rounded-sm shadow-sm" />
                  <h3 className="text-xl sm:text-2xl font-black font-barlow uppercase tracking-tight text-slate-950">
                    Sede & Struttura di Gioco
                  </h3>
                </div>
                {evento.location && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(evento.location)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-amber-700 hover:text-amber-900 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Apri su Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-amber-500" />
                  <strong className="text-base font-bold text-slate-900 font-barlow uppercase tracking-wide">
                    {evento.location}
                  </strong>
                </div>
                {evento.locationDettaglio && (
                  <p className="text-xs sm:text-sm text-slate-600 font-inter leading-relaxed pl-7">
                    {evento.locationDettaglio}
                  </p>
                )}
              </div>
            </div>

            {/* FAQ INTERATTIVE A FISARMONICA */}
            {evento.faq && evento.faq.length > 0 && (
              <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-slate-200 space-y-5">
                <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                  <span className="w-2.5 h-6 bg-[#FFE600] rounded-sm shadow-sm" />
                  <h3 className="text-xl sm:text-2xl font-black font-barlow uppercase tracking-tight text-slate-950 flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-amber-500" />
                    <span>Domande Frequenti</span>
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {evento.faq.map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div key={idx} className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/70">
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          className="w-full flex items-center justify-between gap-3 p-4 text-left font-bold text-sm text-slate-900 hover:bg-slate-100/80 transition-colors cursor-pointer"
                        >
                          <span>{item.domanda}</span>
                          <ChevronDown className={`w-4 h-4 text-amber-600 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-slate-600 font-inter leading-relaxed whitespace-pre-line border-t border-slate-200/60 bg-white">
                            {item.risposta}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CAROSELLO FOTOGRAFICO DELLE SCORSE EDIZIONI */}
            <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-slate-200 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-6 bg-[#FFE600] rounded-sm shadow-sm" />
                  <div>
                    <h3 className="text-xl sm:text-2xl font-black font-barlow uppercase tracking-tight text-slate-950 flex items-center gap-2">
                      <Camera className="w-5 h-5 text-amber-500" />
                      <span>Momenti & Foto delle Scorse Edizioni</span>
                    </h3>
                    <p className="text-xs text-slate-500 font-inter mt-0.5">
                      Gli scatti più belli dal campo, partite, premiazioni e divertimento dei nostri atleti.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-md">
                <StoricoCarousel
                  foto={
                    photosList && photosList.length > 0
                      ? photosList
                      : pastEditionPhotos.length > 0
                        ? pastEditionPhotos
                        : [
                            "https://images.unsplash.com/photo-1592656094267-764a45068526?w=1200&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1544698310-74ea9d1c8258?w=1200&auto=format&fit=crop&q=80",
                            "https://images.unsplash.com/photo-1526676023333-d15fae1b2756?w=1200&auto=format&fit=crop&q=80"
                          ]
                  }
                />
              </div>
            </div>

          </div>

          {/* COLONNA DESTRA (STICKY SIDEBAR BOX ISCRIZIONI & CALL TO ACTION - 1/3) */}
          <div className="lg:col-span-1 lg:sticky lg:top-24 space-y-6">
            
            {/* BOX ISCRIZIONE PRINCIPALE */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-7 text-white shadow-xl space-y-6">
              
              <div className="space-y-4 border-b border-zinc-850 pb-5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-mono tracking-widest text-[#FFE600] font-bold">
                    MODALITÀ DI ADESIONE
                  </span>
                  <span className="text-[10px] font-mono bg-zinc-900 text-zinc-400 px-2 py-0.5 rounded border border-zinc-800 uppercase">
                    {evento.tipo}
                  </span>
                </div>

                {/* Promo attiva in sidebar */}
                {promoStatus.isValidNow && evento.promo && (
                  <div className="p-3.5 rounded-2xl bg-[#FFE600]/10 border border-[#FFE600]/40 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-black uppercase text-[#FFE600]">
                        🔥 {evento.promo.titolo || 'PROMO ATTIVA'}
                      </span>
                      {evento.promo.scadenzaData && (
                        <span className="text-[10px] font-mono font-bold bg-[#FFE600] text-zinc-950 px-2 py-0.5 rounded">
                          -{promoStatus.daysLeft > 0 ? `${promoStatus.daysLeft}g` : promoStatus.countdownText}
                        </span>
                      )}
                    </div>
                    {evento.promo.prezzoScontato && (
                      <div className="flex items-baseline gap-2">
                        {evento.promo.prezzoOriginale && (
                          <span className="text-xs font-mono text-zinc-400 line-through">{evento.promo.prezzoOriginale}</span>
                        )}
                        <span className="text-lg font-black font-barlow text-white">{evento.promo.prezzoScontato}</span>
                      </div>
                    )}
                    {promoStatus.deadlineLabel && (
                      <p className="text-[11px] text-amber-200 font-inter">{promoStatus.deadlineLabel}</p>
                    )}
                  </div>
                )}

                {/* Quota o Prezzo */}
                {evento.camp?.quotaIscrizione && (
                  <div>
                    <span className="text-[10px] uppercase font-mono text-zinc-400 block mb-0.5">Quota Partecipazione:</span>
                    <p className="text-2xl sm:text-3xl font-black font-barlow text-[#FFE600] leading-none">
                      {evento.camp.quotaIscrizione}
                    </p>
                    {evento.camp?.scontiTariffe && (
                      <p className="text-[11px] text-zinc-400 font-inter mt-1.5">
                        {evento.camp.scontiTariffe}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* TASTO ISCRIZIONE DIGITALE (GOLEE) */}
              {evento.visibilitaIscrizioni === 'CHIUSE' ? (
                <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/30 text-center space-y-1.5">
                  <p className="text-red-400 font-bold text-xs uppercase font-barlow tracking-wider">Iscrizioni Chiuse</p>
                  <p className="text-[11px] text-zinc-400 font-inter">Per eventuali posti di riserva o chiarimenti contatta la segreteria.</p>
                </div>
              ) : evento.visibilitaIscrizioni === 'NASCOSTO' ? (
                <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-center space-y-1">
                  <p className="text-zinc-300 font-bold text-xs uppercase font-barlow tracking-wider">Iscrizione in Segreteria</p>
                  <p className="text-[11px] text-zinc-400 font-inter">Le iscrizioni per questa attività sono gestite direttamente in palestra.</p>
                </div>
              ) : evento.linkIscrizione ? (
                <div className="space-y-3">
                  <a
                    href={evento.linkIscrizione.startsWith('http') ? evento.linkIscrizione : `https://${evento.linkIscrizione}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-[#FFE600] hover:bg-[#ebd400] text-zinc-950 font-black py-4 px-5 text-sm uppercase font-barlow tracking-wider rounded-2xl transition-all shadow-lg shadow-[#FFE600]/25 flex justify-center items-center gap-2 group cursor-pointer"
                  >
                    <span>{isGolee ? 'ISCRIVITI SUBITO SU GOLEE' : 'ISCRIVITI ORA ONLINE'}</span>
                    <ExternalLink className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </a>
                  <p className="text-[10px] text-zinc-400 text-center font-mono">
                    Procedura sicura e immediata tramite portale ufficiale.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 text-center space-y-1">
                  <p className="text-zinc-300 font-bold text-xs uppercase font-barlow tracking-wider">Iscrizioni da Definire</p>
                  <p className="text-[11px] text-zinc-400 font-inter">Le modalità di adesione saranno rese note a breve.</p>
                </div>
              )}

              {/* DOWNLOAD / VISUALIZZAZIONE VOLANTINO PDF SE PRESENTE */}
              {evento.pdfModuloCartaceoUrl && (
                <div className="pt-2 border-t border-zinc-850 space-y-2">
                  <div className="flex items-center gap-1.5 text-zinc-400 text-[11px] font-medium">
                    <FileText className="w-3.5 h-3.5 text-[#FFE600] shrink-0" />
                    <span className="truncate">{evento.pdfModuloCartaceoNome || 'Volantino / Modulo Informativo PDF'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openPdfDocument(evento.pdfModuloCartaceoUrl!, evento.pdfModuloCartaceoNome || 'Volantino.pdf')}
                      className="bg-zinc-900 hover:bg-zinc-850 text-[#FFE600] font-bold py-3 px-2 text-xs uppercase font-barlow tracking-wider rounded-xl transition-all flex justify-center items-center gap-1.5 border border-zinc-800 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Visualizza</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadPdfDocument(evento.pdfModuloCartaceoUrl!, evento.pdfModuloCartaceoNome || 'Volantino.pdf')}
                      className="bg-zinc-900 hover:bg-zinc-850 text-white font-bold py-3 px-2 text-xs uppercase font-barlow tracking-wider rounded-xl transition-all flex justify-center items-center gap-1.5 border border-zinc-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#FFE600]" />
                      <span>Scarica PDF</span>
                    </button>
                  </div>
                </div>
              )}

              {/* RICHIESTA INFO INTERATTIVA SU WHATSAPP */}
              <div className="pt-3 border-t border-zinc-850 space-y-3">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 font-bold block">
                  💬 Richiedi Info Personalizzate
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Info generali e disponibilità posti',
                    'Promo / Sconto & Pagamenti',
                    'Hotel, pasti e allergie',
                    'Trasporto / Sconto fratelli'
                  ].map(topic => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setWaTopic(topic)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all cursor-pointer border ${
                        waTopic === topic
                          ? 'bg-[#FFE600] text-zinc-950 border-[#FFE600]'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Nome atleta ed età (opzionale)"
                  value={waAtleta}
                  onChange={e => setWaAtleta(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 focus:border-[#FFE600] rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none"
                />
                <a
                  href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(customWaMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] border border-[#25D366]/30 font-bold py-3 px-4 text-xs uppercase font-barlow tracking-wider rounded-xl transition-all flex justify-center items-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>CHIEDI INFO SU WHATSAPP</span>
                </a>
              </div>

              {/* GARANZIE DI QUALITÀ */}
              <div className="pt-3 border-t border-zinc-850 flex items-center gap-2 text-zinc-400 text-[11px] font-inter">
                <ShieldCheck className="w-4 h-4 text-[#FFE600] shrink-0" />
                <span>Assicurazione Federale FIPAV inclusa per tutti i partecipanti</span>
              </div>

            </div>

            {/* BOX CONTATTI SEGRETERIA */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-3 text-xs">
              <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400 font-bold">Hai dubbi o domande?</p>
              <div className="space-y-2">
                <a href={`tel:${telefono.replace(/\s+/g, '')}`} className="flex items-center gap-2 text-slate-800 hover:text-amber-600 font-medium font-inter">
                  <Phone className="w-3.5 h-3.5 text-amber-500" />
                  <span>{telefono}</span>
                </a>
                <a href={`mailto:${societaInfo?.contatti?.email || 'info@newvolleyacademy.it'}`} className="flex items-center gap-2 text-slate-800 hover:text-amber-600 font-medium font-inter">
                  <Mail className="w-3.5 h-3.5 text-amber-500" />
                  <span>{societaInfo?.contatti?.email || 'info@newvolleyacademy.it'}</span>
                </a>
              </div>
            </div>

          </div>

        </div>
      </div>

      {/* LIGHTBOX FULLSCREEN ZOOM PER LE LOCANDINE */}
      {lightboxOpen && activePoster && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 z-50 bg-zinc-900 hover:bg-[#FFE600] text-white hover:text-zinc-950 p-2.5 rounded-full border border-white/20 cursor-pointer"
            aria-label="Chiudi ingrandimento"
          >
            <X className="w-5 h-5" />
          </button>

          {posterImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePosterIdx((prev) => (prev - 1 + posterImages.length) % posterImages.length);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 z-50 bg-zinc-900 hover:bg-[#FFE600] text-white hover:text-zinc-950 p-3 rounded-full border border-white/20 cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePosterIdx((prev) => (prev + 1) % posterImages.length);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 z-50 bg-zinc-900 hover:bg-[#FFE600] text-white hover:text-zinc-950 p-3 rounded-full border border-white/20 cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <img
            src={activePoster}
            alt={evento.titolo}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] object-contain rounded-2xl shadow-2xl"
          />
        </div>
      )}

    </div>
  );
}
