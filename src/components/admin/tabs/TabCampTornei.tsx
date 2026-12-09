import React, { useState, useEffect } from 'react';
import { 
  Calendar, 
  Plus, 
  Trash2, 
  Edit3, 
  Archive, 
  Upload, 
  FileText, 
  CheckCircle, 
  Clock, 
  MapPin, 
  Users, 
  ExternalLink,
  X,
  AlertCircle,
  Camera,
  Download,
  Info,
  Layers,
  Sparkles,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Sliders,
  Move,
  Eye,
  Tag,
  Check,
  XCircle,
  HelpCircle,
  ImagePlus,
  Star
} from 'lucide-react';
import { 
  db, 
  isDemoMode, 
  EventoCampTorneo,
  VipOspiteEvento,
  OspiteIllustre,
  getCampTorneiAll,
  getOspitiIllustriAll,
  addCampTorneo,
  updateCampTorneo,
  deleteCampTorneo,
  mapToUnifiedEvento,
  openPdfDocument,
  caricaBlobSuStorage
} from '../../../firebase-societa';
import { compressImage, IMAGE_PRESETS, ImagePreset } from '../../../utils/imageCompressor';
import { collection, getDocs, deleteDoc, doc } from 'firebase/firestore';

interface TabCampTorneiProps {
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  caricaFileSuStorage: (file: File, path: string) => Promise<string>;
}

export default function TabCampTornei({ showToast, caricaFileSuStorage }: TabCampTorneiProps) {
  const [eventiList, setEventiList] = useState<EventoCampTorneo[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'attivi' | 'storico'>('attivi');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [uploadingPosters, setUploadingPosters] = useState(false);
  const [galleryProgress, setGalleryProgress] = useState<{ current: number; total: number } | null>(null);
  const [nuovaGalleryUrl, setNuovaGalleryUrl] = useState('');
  const [ospitiHallOfFame, setOspitiHallOfFame] = useState<OspiteIllustre[]>([]);
  const [uploadingVipPhoto, setUploadingVipPhoto] = useState(false);
  const [editingVipIdx, setEditingVipIdx] = useState<number | null>(null);
  const [vipDraft, setVipDraft] = useState<Omit<VipOspiteEvento, 'id'>>({
    nome: '',
    ruoloTitolo: '',
    squadraClub: '',
    presenza: '',
    descrizione: '',
    fotoUrl: '',
    fotoGallery: [],
    inEvidenza: true
  });

  const uploadCompressedEventImage = async (file: File, preset: ImagePreset, storagePath: string): Promise<string> => {
    try {
      const comp = await compressImage(file, preset);
      return await caricaBlobSuStorage(comp.blob, storagePath);
    } catch {
      return await caricaFileSuStorage(file, storagePath);
    }
  };

  const createEmptyEventForm = (): Omit<EventoCampTorneo, 'id'> => ({
    tipo: 'CAMP',
    titolo: '',
    sottotitolo: 'Estate 2027',
    descrizione: '',
    dataPeriodo: '',
    location: 'Palasport Forlì',
    locationDettaglio: '',
    targetEta: '',
    orariInfo: '',
    noteInfo: '',
    stato: 'ATTIVO',
    visibilitaIscrizioni: 'APERTE',
    linkIscrizione: '',
    locandinaUrl: '',
    locandineExtra: [],
    locandinaFit: 'contain',
    locandinaAltezza: 480,
    locandinaPositionY: 50,
    locandinaPositionX: 50,
    fotoGallery: [],
    pdfModuloCartaceoUrl: '',
    pdfModuloCartaceoNome: '',
    ordine: eventiList.length + 1,
    cosaNonIncluso: [],
    programmaGiornata: [],
    faq: [],
    vipOspiti: [],
    promo: {
      attiva: false,
      titolo: '',
      descrizione: '',
      prezzoScontato: '',
      prezzoOriginale: '',
      scadenzaData: '',
      etichettaScadenza: ''
    },
    camp: {
      staffTecnico: 'Staff Qualificato NVA',
      staffDettaglio: '',
      quotaIscrizione: '150€ / settimana',
      scontiTariffe: '',
      cosaCOffriamo: ['Kit Tecnico Ufficiale', 'Assicurazione', 'Merenda'],
      cosaNonIncluso: []
    },
    torneo: {
      categoria: 'Under 16 Femminile',
      numeroSquadre: 8,
      statoTorneo: 'programmato'
    },
    archivio: {
      partecipanti: 50,
      etichettaEdizione: 'Edizione Passata',
      highlight: '',
      foto: []
    }
  });

  // Form State
  const [eventForm, setEventForm] = useState<Omit<EventoCampTorneo, 'id'>>(createEmptyEventForm);

  const [nuovaOfferta, setNuovaOfferta] = useState('');
  const [nuovaEsclusa, setNuovaEsclusa] = useState('');
  const [nuovaLocandinaExtraUrl, setNuovaLocandinaExtraUrl] = useState('');
  const [nuovaTappaOrario, setNuovaTappaOrario] = useState('');
  const [nuovaTappaAttivita, setNuovaTappaAttivita] = useState('');
  const [nuovaFaqDomanda, setNuovaFaqDomanda] = useState('');
  const [nuovaFaqRisposta, setNuovaFaqRisposta] = useState('');

  const loadEventi = async () => {
    try {
      setLoading(true);
      const data = await getCampTorneiAll();

      // Also check legacy collection 'eventi_tornei' for any old test documents
      if (!isDemoMode) {
        try {
          const legacySnap = await getDocs(collection(db, 'eventi_tornei'));
          legacySnap.forEach(d => {
            if (!data.some(e => e.id === d.id)) {
              data.push(mapToUnifiedEvento(d.data(), d.id));
            }
          });
        } catch (legacyErr) {
          console.warn("Nessuna collezione legacy da importare.");
        }
      }

      setEventiList(data);
      getOspitiIllustriAll().then(o => setOspitiHallOfFame(o || [])).catch(() => {});
    } catch (e) {
      console.error(e);
      showToast("Errore nel caricamento camp & tornei.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEventi();
  }, []);

  const resetDraftInputs = () => {
    setNuovaOfferta('');
    setNuovaEsclusa('');
    setNuovaLocandinaExtraUrl('');
    setNuovaGalleryUrl('');
    setNuovaTappaOrario('');
    setNuovaTappaAttivita('');
    setNuovaFaqDomanda('');
    setNuovaFaqRisposta('');
    setEditingVipIdx(null);
    setVipDraft({
      nome: '',
      ruoloTitolo: '',
      squadraClub: '',
      presenza: '',
      descrizione: '',
      fotoUrl: '',
      fotoGallery: [],
      inEvidenza: true
    });
    setSaveError(null);
  };

  const handleOpenNewModal = () => {
    setEditingId(null);
    resetDraftInputs();
    setEventForm(createEmptyEventForm());
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: EventoCampTorneo) => {
    setEditingId(item.id);
    resetDraftInputs();
    const existingGallery = Array.isArray(item.fotoGallery) && item.fotoGallery.length > 0
      ? item.fotoGallery
      : (Array.isArray(item.archivio?.foto) ? item.archivio.foto : []);
    const existingNonIncluso = Array.isArray(item.cosaNonIncluso) && item.cosaNonIncluso.length > 0
      ? item.cosaNonIncluso
      : (Array.isArray(item.camp?.cosaNonIncluso) ? item.camp!.cosaNonIncluso : []);

    setEventForm({
      tipo: item.tipo || 'CAMP',
      titolo: item.titolo || '',
      sottotitolo: item.sottotitolo || '',
      descrizione: item.descrizione || '',
      dataPeriodo: item.dataPeriodo || '',
      location: item.location || '',
      locationDettaglio: item.locationDettaglio || '',
      targetEta: item.targetEta || '',
      orariInfo: item.orariInfo || '',
      noteInfo: item.noteInfo || '',
      stato: item.stato || 'ATTIVO',
      visibilitaIscrizioni: item.visibilitaIscrizioni || 'APERTE',
      linkIscrizione: item.linkIscrizione || '',
      locandinaUrl: item.locandinaUrl || '',
      locandineExtra: Array.isArray(item.locandineExtra) ? item.locandineExtra : [],
      locandinaFit: item.locandinaFit || 'contain',
      locandinaAltezza: typeof item.locandinaAltezza === 'number' ? item.locandinaAltezza : 480,
      locandinaPositionY: typeof item.locandinaPositionY === 'number' ? item.locandinaPositionY : 50,
      locandinaPositionX: typeof item.locandinaPositionX === 'number' ? item.locandinaPositionX : 50,
      fotoGallery: existingGallery,
      pdfModuloCartaceoUrl: item.pdfModuloCartaceoUrl || '',
      pdfModuloCartaceoNome: item.pdfModuloCartaceoNome || '',
      ordine: item.ordine || 1,
      cosaNonIncluso: existingNonIncluso,
      programmaGiornata: Array.isArray(item.programmaGiornata) ? item.programmaGiornata : [],
      faq: Array.isArray(item.faq) ? item.faq : [],
      vipOspiti: Array.isArray(item.vipOspiti) ? item.vipOspiti : [],
      promo: item.promo ? {
        attiva: Boolean(item.promo.attiva),
        titolo: item.promo.titolo || '',
        descrizione: item.promo.descrizione || '',
        prezzoScontato: item.promo.prezzoScontato || '',
        prezzoOriginale: item.promo.prezzoOriginale || '',
        scadenzaData: item.promo.scadenzaData || '',
        etichettaScadenza: item.promo.etichettaScadenza || ''
      } : {
        attiva: false,
        titolo: '',
        descrizione: '',
        prezzoScontato: '',
        prezzoOriginale: '',
        scadenzaData: '',
        etichettaScadenza: ''
      },
      camp: {
        staffTecnico: item.camp?.staffTecnico || 'Staff Qualificato NVA',
        staffDettaglio: item.camp?.staffDettaglio || '',
        quotaIscrizione: item.camp?.quotaIscrizione || '',
        scontiTariffe: item.camp?.scontiTariffe || '',
        cosaCOffriamo: Array.isArray(item.camp?.cosaCOffriamo) ? item.camp.cosaCOffriamo : ['Kit Allenamento', 'Assicurazione'],
        cosaNonIncluso: existingNonIncluso,
        numeroEdizione: item.camp?.numeroEdizione || ''
      },
      torneo: item.torneo || {
        categoria: 'Under 16',
        numeroSquadre: 8,
        statoTorneo: 'programmato'
      },
      archivio: item.archivio || {
        partecipanti: 0,
        etichettaEdizione: 'Edizione Passata',
        highlight: '',
        foto: existingGallery
      }
    });
    setIsModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    if (!eventForm.titolo.trim() || !eventForm.dataPeriodo.trim()) {
      const msg = "Titolo e Periodo date sono obbligatori!";
      setSaveError(msg);
      showToast(msg, "error");
      return;
    }

    setSavingEvent(true);
    try {
      const cleanNonIncluso = (eventForm.cosaNonIncluso || []).map(s => s.trim()).filter(Boolean);
      const cleanOffriamo = (eventForm.camp?.cosaCOffriamo || []).map(s => s.trim()).filter(Boolean);
      let currentVips = [...(eventForm.vipOspiti || [])];
      if (vipDraft.nome.trim()) {
        const autoItem: VipOspiteEvento = {
          id: editingVipIdx !== null && currentVips[editingVipIdx] ? currentVips[editingVipIdx].id : `vip_${Date.now()}`,
          ...vipDraft,
          nome: vipDraft.nome.trim()
        };
        if (editingVipIdx !== null) {
          currentVips[editingVipIdx] = autoItem;
        } else {
          currentVips.push(autoItem);
        }
      }
      const cleanVips = currentVips.filter(v => v.nome && v.nome.trim().length > 0);

      const payload: Omit<EventoCampTorneo, 'id'> = {
        ...eventForm,
        locandinaFit: eventForm.locandinaFit || 'contain',
        locandinaAltezza: eventForm.locandinaAltezza || 480,
        locandinaPositionY: typeof eventForm.locandinaPositionY === 'number' ? eventForm.locandinaPositionY : 50,
        locandinaPositionX: typeof eventForm.locandinaPositionX === 'number' ? eventForm.locandinaPositionX : 50,
        locandineExtra: (eventForm.locandineExtra || []).filter(Boolean),
        fotoGallery: eventForm.fotoGallery || [],
        cosaNonIncluso: cleanNonIncluso,
        programmaGiornata: (eventForm.programmaGiornata || []).filter(p => p.orario.trim() || p.attivita.trim()),
        faq: (eventForm.faq || []).filter(f => f.domanda.trim() && f.risposta.trim()),
        vipOspiti: cleanVips,
        camp: eventForm.camp ? {
          ...eventForm.camp,
          cosaCOffriamo: cleanOffriamo,
          cosaNonIncluso: cleanNonIncluso
        } : undefined,
        archivio: {
          ...(eventForm.archivio || { partecipanti: 0, etichettaEdizione: '', highlight: '', foto: [] }),
          foto: eventForm.fotoGallery || []
        }
      };

      if (editingId) {
        await updateCampTorneo(editingId, payload);
        setEventiList(prev => prev.map(ev => ev.id === editingId ? { ...ev, ...payload, id: editingId } : ev));
        showToast("Modifiche salvate con successo!", "success");
      } else {
        const res = await addCampTorneo(payload);
        setEventiList(prev => [res, ...prev]);
        showToast("Nuovo evento pubblicato online!", "success");
      }
      setIsModalOpen(false);
      setEditingId(null);
    } catch (err: any) {
      console.error("Errore salvataggio evento:", err);
      const msg = err?.message || "Errore nel salvataggio dell'evento.";
      setSaveError(`Impossibile salvare: ${msg}`);
      showToast("Errore nel salvataggio dell'evento.", "error");
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    try {
      await deleteCampTorneo(id);
      if (!isDemoMode) {
        try {
          await deleteDoc(doc(db, 'eventi_tornei', id));
        } catch (e) {}
      }
      showToast("Evento eliminato!", "success");
      setDeletingId(null);
      await loadEventi();
    } catch (e) {
      showToast("Errore durante l'eliminazione.", "error");
    }
  };

  const displayedList = eventiList.filter(e => activeTab === 'attivi' ? e.stato !== 'CONCLUSO' : e.stato === 'CONCLUSO');

  return (
    <div className="space-y-6 text-sm font-sans" id="admin-tab-camp-tornei">
      
      {/* Header Bar */}
      <div className="bg-white border border-zinc-200 p-6 rounded-2xl shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-zinc-100 pb-4">
          <div>
            <div className="flex items-center gap-2 text-amber-600 font-semibold text-xs uppercase tracking-wider">
              <Calendar className="w-4 h-4" />
              <span>Gestione Camp & Tornei</span>
            </div>
            <h3 className="text-xl font-bold text-zinc-950 mt-1">
              Camp Estivi e Manifestazioni Sportive
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              I contenuti inseriti qui si aggiornano in tempo reale nella pagina pubblica Camp & Tornei.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex bg-zinc-100 p-1 rounded-xl border border-zinc-200">
              <button
                onClick={() => setActiveTab('attivi')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === 'attivi' ? 'bg-brand-yellow text-black shadow-sm' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Attivi ({eventiList.filter(e => e.stato !== 'CONCLUSO').length})
              </button>
              <button
                onClick={() => setActiveTab('storico')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activeTab === 'storico' ? 'bg-brand-yellow text-black shadow-sm' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                Storico ({eventiList.filter(e => e.stato === 'CONCLUSO').length})
              </button>
            </div>

            <button
              onClick={handleOpenNewModal}
              className="bg-brand-yellow hover:bg-yellow-400 text-black font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer transition-all shrink-0"
            >
              <Plus className="w-4 h-4" /> + Nuovo Evento
            </button>
          </div>
        </div>
      </div>

      {/* Events List */}
      <div className="bg-white border border-zinc-200 p-6 rounded-2xl shadow-sm space-y-4">
        <h4 className="text-xs font-bold uppercase text-zinc-600 tracking-wider border-b border-zinc-100 pb-2">
          {activeTab === 'attivi' ? 'Eventi Attivi & Iscrizioni Aperte' : 'Storico Edizioni Concluse'} ({displayedList.length})
        </h4>

        {loading ? (
          <div className="py-12 text-center text-zinc-400">Caricamento eventi dal database...</div>
        ) : displayedList.length === 0 ? (
          <div className="py-10 text-center text-zinc-500 bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl space-y-2">
            <Calendar className="w-8 h-8 text-zinc-300 mx-auto" />
            <p className="font-semibold text-zinc-700 text-sm">Nessun evento in questa sezione</p>
            <p className="text-xs text-zinc-400">Clicca sul pulsante in alto a destra per creare il tuo primo evento o camp estivo.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {displayedList.map(item => (
              <div key={item.id} className="bg-zinc-50/80 border border-zinc-200 hover:border-zinc-300 p-4 rounded-xl flex flex-col justify-between space-y-3 shadow-sm transition-all">
                <div className="flex gap-3">
                  {item.locandinaUrl && (
                    <div className="w-16 h-20 rounded-xl overflow-hidden bg-zinc-900 border border-zinc-300 shrink-0">
                      <img src={item.locandinaUrl} alt={item.titolo} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="bg-zinc-900 text-brand-yellow font-bold text-[10px] px-2 py-0.5 rounded uppercase">
                          {item.tipo}
                        </span>
                        {item.promo?.attiva && (
                          <span className="bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px] px-2 py-0.5 rounded uppercase">
                            🔥 Promo
                          </span>
                        )}
                        {item.vipOspiti && item.vipOspiti.length > 0 && (
                          <span className="bg-purple-100 text-purple-800 border border-purple-300 font-bold text-[10px] px-2 py-0.5 rounded uppercase">
                            ⭐ {item.vipOspiti.length} VIP
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                        item.visibilitaIscrizioni === 'APERTE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {item.visibilitaIscrizioni === 'APERTE' ? 'Iscrizioni Aperte' : 'Iscrizioni Chiuse'}
                      </span>
                    </div>

                    <h4 className="font-bold text-zinc-950 text-base mt-1.5 truncate">
                      {item.titolo}
                    </h4>
                    {item.sottotitolo && (
                      <p className="text-xs font-semibold text-amber-700 mt-0.5 truncate">{item.sottotitolo}</p>
                    )}
                    <p className="text-zinc-600 text-xs mt-1 line-clamp-2">
                      {item.descrizione}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="pt-2.5 border-t border-zinc-200/80 flex items-center justify-between text-xs text-zinc-600 flex-wrap gap-2">
                    <span className="flex items-center gap-1 font-semibold">
                      <Clock className="w-3.5 h-3.5 text-amber-500" /> {item.dataPeriodo}
                    </span>
                    <span>📍 {item.location}</span>
                  </div>
                </div>

                <div className="flex justify-end items-center gap-2 pt-2 border-t border-zinc-200">
                  <button
                    onClick={() => handleOpenEditModal(item)}
                    className="bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-300 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Modifica
                  </button>

                  {deletingId === item.id ? (
                    <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg text-xs">
                      <span className="text-rose-700 font-bold text-[10px]">Eliminare?</span>
                      <button
                        onClick={() => handleDeleteEvent(item.id)}
                        className="bg-rose-600 hover:bg-rose-700 text-white px-2 py-0.5 rounded font-bold text-[10px] cursor-pointer"
                      >
                        SÌ
                      </button>
                      <button
                        onClick={() => setDeletingId(null)}
                        className="bg-zinc-200 hover:bg-zinc-300 text-zinc-700 px-1.5 py-0.5 rounded font-bold text-[10px] cursor-pointer"
                      >
                        NO
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setDeletingId(item.id)}
                      className="bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 p-1.5 rounded-lg transition-colors cursor-pointer"
                      title="Elimina evento"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE / EDIT EVENT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-zinc-300 rounded-2xl w-full max-w-4xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-zinc-200 pb-3 sticky top-0 bg-white z-20">
              <h3 className="text-base font-bold text-zinc-950 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-amber-500" />
                {editingId ? `Modifica Evento: ${eventForm.titolo}` : 'Crea Nuovo Evento o Camp'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-zinc-400 hover:text-zinc-600 cursor-pointer p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Tipo Evento *</label>
                  <select
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.tipo}
                    onChange={e => setEventForm({ ...eventForm, tipo: e.target.value as any })}
                  >
                    <option value="CAMP">☀️ Summer Camp</option>
                    <option value="TORNEO">🏆 Torneo / NVA Cup</option>
                    <option value="GENERICO">📅 Evento Speciale / Open Day</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Stato Pubblicazione *</label>
                  <select
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.stato}
                    onChange={e => setEventForm({ ...eventForm, stato: e.target.value as any })}
                  >
                    <option value="ATTIVO">Attivo (Visibile in HomePage / Camp)</option>
                    <option value="CONCLUSO">Concluso (Spostato nello Storico)</option>
                    <option value="NASCOSTO">Nascosto (Bozza)</option>
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Titolo Evento *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. Summer Camp 2027"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.titolo}
                    onChange={e => setEventForm({ ...eventForm, titolo: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Sottotitolo / Edizione</label>
                  <input
                    type="text"
                    placeholder="es. New Volley Academy Estate 2027"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.sottotitolo}
                    onChange={e => setEventForm({ ...eventForm, sottotitolo: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Periodo / Date *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. Dal 27 Giugno al 3 Luglio 2027"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.dataPeriodo}
                    onChange={e => setEventForm({ ...eventForm, dataPeriodo: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Sede / Location *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. Villaggio San Pellegrino - Misano Adriatico"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.location}
                    onChange={e => setEventForm({ ...eventForm, location: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Dettaglio Sede / Hotel / Indirizzo</label>
                  <input
                    type="text"
                    placeholder="es. Hotel 3 stelle, spiaggia privata, piscina, campi in sabbia e palestre"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.locationDettaglio || ''}
                    onChange={e => setEventForm({ ...eventForm, locationDettaglio: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Stato Iscrizioni</label>
                  <select
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.visibilitaIscrizioni}
                    onChange={e => setEventForm({ ...eventForm, visibilitaIscrizioni: e.target.value as any })}
                  >
                    <option value="APERTE">Iscrizioni Aperte</option>
                    <option value="CHIUSE">Iscrizioni Chiuse</option>
                    <option value="NASCOSTO">Gestite in segreteria (Nascosto)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Età / Target Partecipanti</label>
                  <input
                    type="text"
                    placeholder="es. Ragazzi e Ragazze 9–18 anni (nati 2009–2018)"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.targetEta || ''}
                    onChange={e => setEventForm({ ...eventForm, targetEta: e.target.value })}
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Link Iscrizione (Golee o Google Forms)</label>
                  <input
                    type="text"
                    placeholder="https://golee.it/..."
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.linkIscrizione || ''}
                    onChange={e => setEventForm({ ...eventForm, linkIscrizione: e.target.value })}
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Descrizione / Presentazione Estesa</label>
                  <textarea
                    rows={4}
                    placeholder="Descrivi l'evento o il camp..."
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.descrizione}
                    onChange={e => setEventForm({ ...eventForm, descrizione: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Orari / Check-in & Check-out</label>
                  <input
                    type="text"
                    placeholder="es. Check-in Domenica ore 15:00 • Check-out Sabato ore 12:00"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.orariInfo || ''}
                    onChange={e => setEventForm({ ...eventForm, orariInfo: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Note Utili / Documenti & Pagamenti</label>
                  <input
                    type="text"
                    placeholder="es. Certificato medico non agonistico obbligatorio • Saldo rateale da Febbraio"
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                    value={eventForm.noteInfo || ''}
                    onChange={e => setEventForm({ ...eventForm, noteInfo: e.target.value })}
                  />
                </div>

                {/* Specifics for CAMP */}
                {eventForm.tipo === 'CAMP' && (
                  <>
                    <div className="space-y-1">
                      <label className="text-zinc-600 text-xs font-semibold uppercase">Staff Tecnico & Ospiti</label>
                      <input
                        type="text"
                        placeholder="es. Staff Qualificato NVA - Super Star Caterina Bosetti"
                        className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        value={eventForm.camp?.staffTecnico || ''}
                        onChange={e => setEventForm({
                          ...eventForm,
                          camp: { ...eventForm.camp!, staffTecnico: e.target.value }
                        })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-zinc-600 text-xs font-semibold uppercase">Dettagli Staff & Ospiti (Esteso)</label>
                      <input
                        type="text"
                        placeholder="es. Allenatori FIPAV di 2°/3° grado + Ospiti di Serie A1"
                        className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        value={eventForm.camp?.staffDettaglio || ''}
                        onChange={e => setEventForm({
                          ...eventForm,
                          camp: { ...eventForm.camp!, staffDettaglio: e.target.value }
                        })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-zinc-600 text-xs font-semibold uppercase">Quota Iscrizione Base</label>
                      <input
                        type="text"
                        placeholder="es. 490€ / settimana"
                        className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        value={eventForm.camp?.quotaIscrizione || ''}
                        onChange={e => setEventForm({
                          ...eventForm,
                          camp: { ...eventForm.camp!, quotaIscrizione: e.target.value }
                        })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-zinc-600 text-xs font-semibold uppercase">Note Sconti / Agevolazioni Fisse</label>
                      <input
                        type="text"
                        placeholder="es. Sconto fratelli -10% • Sconto tesserati NVA"
                        className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        value={eventForm.camp?.scontiTariffe || ''}
                        onChange={e => setEventForm({
                          ...eventForm,
                          camp: { ...eventForm.camp!, scontiTariffe: e.target.value }
                        })}
                      />
                    </div>
                  </>
                )}

                {/* Specifics for TORNEO */}
                {eventForm.tipo === 'TORNEO' && (
                  <>
                    <div className="space-y-1">
                      <label className="text-zinc-600 text-xs font-semibold uppercase">Categoria Torneo</label>
                      <input
                        type="text"
                        placeholder="es. Under 16 Femminile"
                        className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        value={eventForm.torneo?.categoria || ''}
                        onChange={e => setEventForm({
                          ...eventForm,
                          torneo: { ...eventForm.torneo!, categoria: e.target.value }
                        })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-zinc-600 text-xs font-semibold uppercase">Numero Squadre</label>
                      <input
                        type="number"
                        placeholder="8"
                        className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        value={eventForm.torneo?.numeroSquadre || 8}
                        onChange={e => setEventForm({
                          ...eventForm,
                          torneo: { ...eventForm.torneo!, numeroSquadre: parseInt(e.target.value, 10) || 8 }
                        })}
                      />
                    </div>
                  </>
                )}

                {/* PROMOZIONE / SCONTO A TEMPO */}
                <div className="sm:col-span-2 bg-gradient-to-br from-amber-50 to-yellow-50/60 border border-amber-300/80 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Tag className="w-4 h-4 text-amber-600" />
                      <div>
                        <span className="text-xs font-black uppercase text-zinc-900 block">
                          🔥 Promozione & Sconto a Tempo (Countdown Live)
                        </span>
                        <span className="text-[11px] text-zinc-600">
                          Mostra un badge offerta con conto alla rovescia fino alla data scelta (es. sconto entro fine 2026).
                        </span>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 cursor-pointer select-none bg-white px-3 py-1.5 rounded-xl border border-amber-300 shadow-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(eventForm.promo?.attiva)}
                        onChange={e => setEventForm({
                          ...eventForm,
                          promo: {
                            ...(eventForm.promo || {}),
                            attiva: e.target.checked
                          }
                        })}
                        className="accent-amber-500 w-4 h-4 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-zinc-900">
                        {eventForm.promo?.attiva ? 'Promo Attiva' : 'Attiva Promo'}
                      </span>
                    </label>
                  </div>

                  {eventForm.promo?.attiva && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-amber-200/80">
                      <div className="space-y-1">
                        <label className="text-zinc-700 text-[11px] font-bold uppercase">Titolo Promozione</label>
                        <input
                          type="text"
                          placeholder="es. EARLY BIRD • PROMO FINE 2026"
                          className="w-full bg-white border border-amber-300 rounded-xl p-2 text-xs font-semibold text-zinc-900"
                          value={eventForm.promo?.titolo || ''}
                          onChange={e => setEventForm({
                            ...eventForm,
                            promo: { ...eventForm.promo!, titolo: e.target.value }
                          })}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-zinc-700 text-[11px] font-bold uppercase">Data Scadenza Offerta (Countdown Automatico)</label>
                        <input
                          type="date"
                          className="w-full bg-white border border-amber-300 rounded-xl p-2 text-xs font-semibold text-zinc-900"
                          value={eventForm.promo?.scadenzaData || ''}
                          onChange={e => setEventForm({
                            ...eventForm,
                            promo: { ...eventForm.promo!, scadenzaData: e.target.value }
                          })}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-zinc-700 text-[11px] font-bold uppercase">Sconto / Prezzo in Promo</label>
                        <input
                          type="text"
                          placeholder="es. SCONTO 50€ (Caparra 50€)"
                          className="w-full bg-white border border-amber-300 rounded-xl p-2 text-xs font-bold text-emerald-700"
                          value={eventForm.promo?.prezzoScontato || ''}
                          onChange={e => setEventForm({
                            ...eventForm,
                            promo: { ...eventForm.promo!, prezzoScontato: e.target.value }
                          })}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-zinc-700 text-[11px] font-bold uppercase">Prezzo Standard Barrato (Opzionale)</label>
                        <input
                          type="text"
                          placeholder="es. € 490"
                          className="w-full bg-white border border-amber-300 rounded-xl p-2 text-xs font-medium text-zinc-700"
                          value={eventForm.promo?.prezzoOriginale || ''}
                          onChange={e => setEventForm({
                            ...eventForm,
                            promo: { ...eventForm.promo!, prezzoOriginale: e.target.value }
                          })}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-zinc-700 text-[11px] font-bold uppercase">Etichetta Scadenza (Testo visibile)</label>
                        <input
                          type="text"
                          placeholder="es. Valida fino al 31/12/2026"
                          className="w-full bg-white border border-amber-300 rounded-xl p-2 text-xs font-medium text-zinc-900"
                          value={eventForm.promo?.etichettaScadenza || ''}
                          onChange={e => setEventForm({
                            ...eventForm,
                            promo: { ...eventForm.promo!, etichettaScadenza: e.target.value }
                          })}
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-zinc-700 text-[11px] font-bold uppercase">Dettaglio / Regolamento Promo</label>
                        <textarea
                          rows={2}
                          placeholder="es. Versando 50€ di acconto entro il 31/12/2026 blocchi il posto e ottieni 50€ di sconto immediato! Saldo da febbraio 2027."
                          className="w-full bg-white border border-amber-300 rounded-xl p-2 text-xs font-medium text-zinc-900"
                          value={eventForm.promo?.descrizione || ''}
                          onChange={e => setEventForm({
                            ...eventForm,
                            promo: { ...eventForm.promo!, descrizione: e.target.value }
                          })}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* COSA È INCLUSO & COSA NON È INCLUSO */}
                <div className="sm:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* COSA È INCLUSO */}
                  <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 space-y-3">
                    <div>
                      <label className="text-emerald-950 text-xs font-black uppercase flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4 text-emerald-600" />
                        <span>Cosa è Incluso nella Quota</span>
                      </label>
                      <p className="text-[11px] text-emerald-800/80">
                        Modifica, rimuovi o aggiungi ciò che è compreso nell'iscrizione.
                      </p>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {(eventForm.camp?.cosaCOffriamo || []).map((voce, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={voce}
                            onChange={e => {
                              const next = [...(eventForm.camp?.cosaCOffriamo || [])];
                              next[idx] = e.target.value;
                              setEventForm({
                                ...eventForm,
                                camp: { ...(eventForm.camp || { staffTecnico: '', staffDettaglio: '', quotaIscrizione: '', scontiTariffe: '', cosaCOffriamo: [] }), cosaCOffriamo: next }
                              });
                            }}
                            className="flex-1 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = (eventForm.camp?.cosaCOffriamo || []).filter((_, i) => i !== idx);
                              setEventForm({
                                ...eventForm,
                                camp: { ...(eventForm.camp || { staffTecnico: '', staffDettaglio: '', quotaIscrizione: '', scontiTariffe: '', cosaCOffriamo: [] }), cosaCOffriamo: next }
                              });
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                            title="Rimuovi voce"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Aggiungi voce inclusa..."
                        value={nuovaOfferta}
                        onChange={e => setNuovaOfferta(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (!nuovaOfferta.trim()) return;
                            const next = [...(eventForm.camp?.cosaCOffriamo || []), nuovaOfferta.trim()];
                            setEventForm({
                              ...eventForm,
                              camp: { ...(eventForm.camp || { staffTecnico: '', staffDettaglio: '', quotaIscrizione: '', scontiTariffe: '', cosaCOffriamo: [] }), cosaCOffriamo: next }
                            });
                            setNuovaOfferta('');
                          }
                        }}
                        className="flex-1 bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!nuovaOfferta.trim()) return;
                          const next = [...(eventForm.camp?.cosaCOffriamo || []), nuovaOfferta.trim()];
                          setEventForm({
                            ...eventForm,
                            camp: { ...(eventForm.camp || { staffTecnico: '', staffDettaglio: '', quotaIscrizione: '', scontiTariffe: '', cosaCOffriamo: [] }), cosaCOffriamo: next }
                          });
                          setNuovaOfferta('');
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Aggiungi
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {['Pensione Completa Hotel 3★', 'Spiaggia Privata & Piscina', 'Ingresso Aquafan Riccione', 'Kit Tecnico Ufficiale', 'Assicurazione FIPAV'].map(preset => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const current = eventForm.camp?.cosaCOffriamo || [];
                            if (current.includes(preset)) return;
                            setEventForm({
                              ...eventForm,
                              camp: { ...(eventForm.camp || { staffTecnico: '', staffDettaglio: '', quotaIscrizione: '', scontiTariffe: '', cosaCOffriamo: [] }), cosaCOffriamo: [...current, preset] }
                            });
                          }}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* COSA NON È INCLUSO */}
                  <div className="bg-rose-50/50 border border-rose-200 rounded-2xl p-4 space-y-3">
                    <div>
                      <label className="text-rose-950 text-xs font-black uppercase flex items-center gap-1.5">
                        <XCircle className="w-4 h-4 text-rose-600" />
                        <span>Cosa NON è Incluso nella Quota</span>
                      </label>
                      <p className="text-[11px] text-rose-800/80">
                        Specifica spese escluse (es. tassa di soggiorno, trasporto A/R, extra).
                      </p>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {(eventForm.cosaNonIncluso || []).map((voce, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={voce}
                            onChange={e => {
                              const next = [...(eventForm.cosaNonIncluso || [])];
                              next[idx] = e.target.value;
                              setEventForm({ ...eventForm, cosaNonIncluso: next });
                            }}
                            className="flex-1 bg-white border border-rose-200 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = (eventForm.cosaNonIncluso || []).filter((_, i) => i !== idx);
                              setEventForm({ ...eventForm, cosaNonIncluso: next });
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                            title="Rimuovi voce"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Aggiungi voce NON inclusa..."
                        value={nuovaEsclusa}
                        onChange={e => setNuovaEsclusa(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (!nuovaEsclusa.trim()) return;
                            setEventForm({
                              ...eventForm,
                              cosaNonIncluso: [...(eventForm.cosaNonIncluso || []), nuovaEsclusa.trim()]
                            });
                            setNuovaEsclusa('');
                          }
                        }}
                        className="flex-1 bg-white border border-rose-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!nuovaEsclusa.trim()) return;
                          setEventForm({
                            ...eventForm,
                            cosaNonIncluso: [...(eventForm.cosaNonIncluso || []), nuovaEsclusa.trim()]
                          });
                          setNuovaEsclusa('');
                        }}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Aggiungi
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {['Tassa di soggiorno', 'Trasporto A/R in struttura', 'Spese personali extra', 'Certificato medico agonistico/sportivo'].map(preset => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const current = eventForm.cosaNonIncluso || [];
                            if (current.includes(preset)) return;
                            setEventForm({ ...eventForm, cosaNonIncluso: [...current, preset] });
                          }}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-white hover:bg-rose-100 text-rose-800 border border-rose-200 cursor-pointer"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Locandina / Immagine di Copertina */}
                <div className="space-y-3 sm:col-span-2 bg-zinc-50 border border-zinc-200 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-zinc-800 text-xs font-bold uppercase flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-amber-500" />
                        <span>Locandina / Foto di Copertina</span>
                      </label>
                      <p className="text-[11px] text-zinc-500">
                        Carica la locandina o foto principale. Puoi regolare altezza, centratura e visualizzazione intera senza tagli.
                      </p>
                    </div>
                    <label className="bg-zinc-900 hover:bg-black text-white px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer text-xs font-medium shrink-0 shadow-sm">
                      <Upload className="w-4 h-4 text-brand-yellow" /> Carica Foto
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            showToast("Ottimizzazione e caricamento locandina...", "info");
                            const url = await uploadCompressedEventImage(file, IMAGE_PRESETS.EVENTO_COVER, `eventi/${Date.now()}_cover.webp`);
                            setEventForm(prev => ({
                              ...prev,
                              locandinaUrl: url
                            }));
                            showToast("Locandina caricata con successo!", "success");
                          } catch (err) {
                            showToast("Errore caricamento immagine.", "error");
                          } finally {
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* Input manuale URL */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="https://... o incolla link immagine"
                      className="flex-1 min-w-0 bg-white border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                      value={eventForm.locandinaUrl || ''}
                      onChange={e => setEventForm({ ...eventForm, locandinaUrl: e.target.value })}
                    />
                    {eventForm.locandinaUrl && (
                      <button
                        type="button"
                        onClick={() => setEventForm({ ...eventForm, locandinaUrl: '' })}
                        className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-bold border border-red-200 cursor-pointer"
                      >
                        Rimuovi
                      </button>
                    )}
                  </div>

                  {/* Controlli di Regolazione Centratura e Altezza (visibili se c'è un'immagine) */}
                  {eventForm.locandinaUrl && (
                    <div className="pt-3 border-t border-zinc-200 space-y-4">
                      {/* Selettore Modalità Fit */}
                      <div className="space-y-1.5">
                        <label className="text-zinc-700 text-xs font-bold flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-brand-yellow" />
                          <span>Modalità di Visualizzazione</span>
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setEventForm({ ...eventForm, locandinaFit: 'contain' })}
                            className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all ${
                              (eventForm.locandinaFit || 'contain') === 'contain'
                                ? 'bg-amber-50 border-amber-400 text-amber-900 shadow-sm'
                                : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                            }`}
                          >
                            <span className="text-base">✨</span>
                            <div className="text-left">
                              <p className="font-bold">Adatta (Intera, Mai Tagliata)</p>
                              <p className="text-[10px] text-zinc-500 font-normal">Perfetta per locandine verticali e pantera, 100% visibile</p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setEventForm({ ...eventForm, locandinaFit: 'cover' })}
                            className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all ${
                              eventForm.locandinaFit === 'cover'
                                ? 'bg-amber-50 border-amber-400 text-amber-900 shadow-sm'
                                : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
                            }`}
                          >
                            <span className="text-base">🖼️</span>
                            <div className="text-left">
                              <p className="font-bold">Riempi / Panoramica (Cover)</p>
                              <p className="text-[10px] text-zinc-500 font-normal">Riempie l'intero spazio usando la centratura impostata</p>
                            </div>
                          </button>
                        </div>
                      </div>

                      {/* Slider di Regolazione */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-3 rounded-xl border border-zinc-200">
                        {/* Altezza Box */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-zinc-700">Altezza Riquadro:</span>
                            <span className="font-mono text-amber-700 font-bold">{eventForm.locandinaAltezza || 480}px</span>
                          </div>
                          <input
                            type="range"
                            min="300"
                            max="650"
                            step="10"
                            value={eventForm.locandinaAltezza || 480}
                            onChange={e => setEventForm({ ...eventForm, locandinaAltezza: parseInt(e.target.value, 10) })}
                            className="w-full accent-amber-500 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] text-zinc-400">
                            <span>Compatta (300px)</span>
                            <span>Alta (650px)</span>
                          </div>
                        </div>

                        {/* Centratura Verticale (Y) */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-zinc-700">Centratura Verticale (Y):</span>
                            <span className="font-mono text-amber-700 font-bold">{eventForm.locandinaPositionY ?? 50}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            step="1"
                            value={eventForm.locandinaPositionY ?? 50}
                            onChange={e => setEventForm({ ...eventForm, locandinaPositionY: parseInt(e.target.value, 10) })}
                            className="w-full accent-amber-500 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] text-zinc-400">
                            <span>In alto (0%)</span>
                            <span>Centro (50%)</span>
                            <span>In basso (100%)</span>
                          </div>
                        </div>

                        {/* Centratura Orizzontale (X) */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-zinc-700">Centratura Orizzontale (X):</span>
                            <span className="font-mono text-amber-700 font-bold">{eventForm.locandinaPositionX ?? 50}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            step="1"
                            value={eventForm.locandinaPositionX ?? 50}
                            onChange={e => setEventForm({ ...eventForm, locandinaPositionX: parseInt(e.target.value, 10) })}
                            className="w-full accent-amber-500 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] text-zinc-400">
                            <span>Sinistra (0%)</span>
                            <span>Centro (50%)</span>
                            <span>Destra (100%)</span>
                          </div>
                        </div>
                      </div>

                      {/* Anteprima Live nel form */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-zinc-600 text-xs font-semibold flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5 text-zinc-500" />
                            <span>Anteprima dal Vivo (Come apparirà nella pagina dell'evento):</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setEventForm({ ...eventForm, locandinaPositionX: 50, locandinaPositionY: 50, locandinaAltezza: 480 })}
                            className="text-[11px] text-amber-600 hover:text-amber-700 font-medium underline cursor-pointer"
                          >
                            Ripristina default
                          </button>
                        </div>
                        <div 
                          className="relative w-full rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-950 flex items-center justify-center shadow-inner"
                          style={{ height: `${Math.min(eventForm.locandinaAltezza || 480, 320)}px` }}
                        >
                          {/* Sfondo sfumato ambientale */}
                          <img
                            src={eventForm.locandinaUrl}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-cover blur-xl opacity-35 scale-110 pointer-events-none"
                          />
                          {/* Foto centrata con i parametri */}
                          <img
                            src={eventForm.locandinaUrl}
                            alt="Anteprima centratura"
                            className={`relative z-10 w-full h-full ${
                              eventForm.locandinaFit === 'cover' ? 'object-cover' : 'object-contain'
                            }`}
                            style={{
                              objectPosition: `${eventForm.locandinaPositionX ?? 50}% ${eventForm.locandinaPositionY ?? 50}%`
                            }}
                          />
                          <div className="absolute bottom-2 left-2 z-20 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-lg text-[10px] font-mono text-zinc-300">
                            Modalità: {eventForm.locandinaFit === 'cover' ? 'Riempi (Cover)' : 'Adatta Intera (Contain)'} • {eventForm.locandinaPositionX ?? 50}% X • {eventForm.locandinaPositionY ?? 50}% Y
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* ALTRE FOTO DELLE LOCANDINE (CAROSELLO LOCANDINE IN TESTA + ZOOM) */}
                <div className="space-y-3 sm:col-span-2 bg-amber-50/40 border border-amber-200 rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="text-zinc-900 text-xs font-bold uppercase flex items-center gap-1.5">
                        <ImagePlus className="w-4 h-4 text-amber-600" />
                        <span>Maggiori Foto delle Locandine / Flyer Aggiuntivi ({(eventForm.locandineExtra || []).length})</span>
                      </label>
                      <p className="text-[11px] text-zinc-600">
                        Carica retro locandina, brochure hotel, locandine ospiti o tariffe: saranno sfogliabili e ingrandibili in cima alla pagina.
                      </p>
                    </div>

                    <label className={`bg-zinc-900 hover:bg-black text-[#FFE600] px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer text-xs font-bold shadow-sm shrink-0 transition-all ${
                      uploadingPosters ? 'opacity-50 pointer-events-none' : ''
                    }`}>
                      {uploadingPosters ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{uploadingPosters ? 'Caricamento...' : 'Carica Altre Locandine'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []) as File[];
                          if (files.length === 0) return;
                          setUploadingPosters(true);
                          const uploadedUrls: string[] = [];
                          for (let i = 0; i < files.length; i++) {
                            try {
                              const url = await uploadCompressedEventImage(files[i], IMAGE_PRESETS.EVENTO_COVER, `eventi/locandine_${Date.now()}_${i}.webp`);
                              if (url) uploadedUrls.push(url);
                            } catch (err) {
                              console.error("Errore upload locandina extra:", err);
                            }
                          }
                          if (uploadedUrls.length > 0) {
                            setEventForm(prev => ({
                              ...prev,
                              locandineExtra: [...(prev.locandineExtra || []), ...uploadedUrls]
                            }));
                            showToast(`${uploadedUrls.length} locandine aggiunte! Ricorda di cliccare Salva Modifiche.`, "success");
                          } else {
                            showToast("Errore nel caricamento locandine.", "error");
                          }
                          setUploadingPosters(false);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {/* Incolla link manuale locandina extra */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Oppure incolla link immagine locandina extra (https://...)"
                      className="flex-1 min-w-0 bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs text-zinc-900"
                      value={nuovaLocandinaExtraUrl}
                      onChange={e => setNuovaLocandinaExtraUrl(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!nuovaLocandinaExtraUrl.trim()) return;
                        setEventForm(prev => ({
                          ...prev,
                          locandineExtra: [...(prev.locandineExtra || []), nuovaLocandinaExtraUrl.trim()]
                        }));
                        setNuovaLocandinaExtraUrl('');
                      }}
                      className="px-3 py-2 bg-amber-400 hover:bg-amber-500 text-zinc-950 font-bold text-xs rounded-xl cursor-pointer shrink-0"
                    >
                      + Aggiungi Link
                    </button>
                  </div>

                  {(eventForm.locandineExtra || []).length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 pt-1">
                      {(eventForm.locandineExtra || []).map((imgUrl, idx) => (
                        <div key={idx} className="relative aspect-[3/4] rounded-xl overflow-hidden border border-amber-300 bg-zinc-950 group shadow-sm">
                          <img src={imgUrl} alt={`Locandina extra ${idx + 1}`} className="w-full h-full object-contain" />
                          <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  const list = [...(eventForm.locandineExtra || [])];
                                  [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
                                  setEventForm({ ...eventForm, locandineExtra: list });
                                }}
                                className="p-1 rounded bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 cursor-pointer"
                                title="Sposta prima"
                              >
                                <ChevronLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEventForm({
                                    ...eventForm,
                                    locandineExtra: (eventForm.locandineExtra || []).filter((_, i) => i !== idx)
                                  });
                                }}
                                className="p-1 rounded bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                                title="Elimina"
                              >
                                <X className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === (eventForm.locandineExtra?.length || 0) - 1}
                                onClick={() => {
                                  const list = [...(eventForm.locandineExtra || [])];
                                  [list[idx + 1], list[idx]] = [list[idx], list[idx + 1]];
                                  setEventForm({ ...eventForm, locandineExtra: list });
                                }}
                                className="p-1 rounded bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 cursor-pointer"
                                title="Sposta dopo"
                              >
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const oldMain = eventForm.locandinaUrl;
                                const remaining = (eventForm.locandineExtra || []).filter((_, i) => i !== idx);
                                if (oldMain) remaining.unshift(oldMain);
                                setEventForm({
                                  ...eventForm,
                                  locandinaUrl: imgUrl,
                                  locandineExtra: remaining
                                });
                                showToast("Impostata come locandina principale!", "success");
                              }}
                              className="w-full py-1 rounded bg-[#FFE600] text-zinc-950 font-bold text-[9px] uppercase cursor-pointer"
                            >
                              Usa come Copertina
                            </button>
                          </div>
                          <span className="absolute bottom-1 left-1 bg-black/75 text-[9px] font-mono px-1.5 py-0.5 rounded text-amber-300">
                            Flyer #{idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* PROGRAMMA / GIORNATA TIPO & FAQ INTERATTIVE */}
                <div className="sm:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* PROGRAMMA GIORNATA */}
                  <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3">
                    <div>
                      <label className="text-zinc-900 text-xs font-bold uppercase flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-500" />
                        <span>Programma / Giornata Tipo ({(eventForm.programmaGiornata || []).length})</span>
                      </label>
                      <p className="text-[11px] text-zinc-500">
                        Es. 09:00 Allenamento Tecnico • 15:30 Tornei in Spiaggia / Aquafan.
                      </p>
                    </div>

                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {(eventForm.programmaGiornata || []).map((tappa, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={tappa.orario}
                            onChange={e => {
                              const next = [...(eventForm.programmaGiornata || [])];
                              next[idx] = { ...next[idx], orario: e.target.value };
                              setEventForm({ ...eventForm, programmaGiornata: next });
                            }}
                            placeholder="09:00"
                            className="w-20 bg-white border border-zinc-300 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-zinc-900"
                          />
                          <input
                            type="text"
                            value={tappa.attivita}
                            onChange={e => {
                              const next = [...(eventForm.programmaGiornata || [])];
                              next[idx] = { ...next[idx], attivita: e.target.value };
                              setEventForm({ ...eventForm, programmaGiornata: next });
                            }}
                            placeholder="Attività..."
                            className="flex-1 bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900"
                          />
                          <button
                            type="button"
                            onClick={() => setEventForm({
                              ...eventForm,
                              programmaGiornata: (eventForm.programmaGiornata || []).filter((_, i) => i !== idx)
                            })}
                            className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Ora (es. 09:00)"
                        value={nuovaTappaOrario}
                        onChange={e => setNuovaTappaOrario(e.target.value)}
                        className="w-24 bg-white border border-zinc-300 rounded-lg px-2 py-1.5 text-xs font-mono text-zinc-900"
                      />
                      <input
                        type="text"
                        placeholder="Attività (es. Allenamento tecnico)"
                        value={nuovaTappaAttivita}
                        onChange={e => setNuovaTappaAttivita(e.target.value)}
                        className="flex-1 bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!nuovaTappaAttivita.trim()) return;
                          setEventForm({
                            ...eventForm,
                            programmaGiornata: [
                              ...(eventForm.programmaGiornata || []),
                              { orario: nuovaTappaOrario.trim() || 'In giornata', attivita: nuovaTappaAttivita.trim() }
                            ]
                          });
                          setNuovaTappaOrario('');
                          setNuovaTappaAttivita('');
                        }}
                        className="px-3 py-1.5 bg-zinc-900 hover:bg-black text-white rounded-lg text-xs font-bold cursor-pointer shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* FAQ INTERATTIVE */}
                  <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3">
                    <div>
                      <label className="text-zinc-900 text-xs font-bold uppercase flex items-center gap-1.5">
                        <HelpCircle className="w-4 h-4 text-amber-500" />
                        <span>Domande Frequenti / FAQ ({(eventForm.faq || []).length})</span>
                      </label>
                      <p className="text-[11px] text-zinc-500">
                        Appaiono come fisarmonica interattiva nella scheda evento.
                      </p>
                    </div>

                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {(eventForm.faq || []).map((f, idx) => (
                        <div key={idx} className="bg-white border border-zinc-200 rounded-xl p-2 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={f.domanda}
                              onChange={e => {
                                const next = [...(eventForm.faq || [])];
                                next[idx] = { ...next[idx], domanda: e.target.value };
                                setEventForm({ ...eventForm, faq: next });
                              }}
                              placeholder="Domanda..."
                              className="flex-1 bg-zinc-50 border border-zinc-200 rounded-lg px-2 py-1 text-xs font-bold text-zinc-900"
                            />
                            <button
                              type="button"
                              onClick={() => setEventForm({
                                ...eventForm,
                                faq: (eventForm.faq || []).filter((_, i) => i !== idx)
                              })}
                              className="p-1 text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={f.risposta}
                            onChange={e => {
                              const next = [...(eventForm.faq || [])];
                              next[idx] = { ...next[idx], risposta: e.target.value };
                              setEventForm({ ...eventForm, faq: next });
                            }}
                            placeholder="Risposta..."
                            className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-2 py-1 text-xs text-zinc-700"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <input
                        type="text"
                        placeholder="Domanda (es. Come funziona la promo 50€?)"
                        value={nuovaFaqDomanda}
                        onChange={e => setNuovaFaqDomanda(e.target.value)}
                        className="w-full bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-zinc-900"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Risposta chiara per genitori/atleti..."
                          value={nuovaFaqRisposta}
                          onChange={e => setNuovaFaqRisposta(e.target.value)}
                          className="flex-1 bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!nuovaFaqDomanda.trim() || !nuovaFaqRisposta.trim()) return;
                            setEventForm({
                              ...eventForm,
                              faq: [
                                ...(eventForm.faq || []),
                                { domanda: nuovaFaqDomanda.trim(), risposta: nuovaFaqRisposta.trim() }
                              ]
                            });
                            setNuovaFaqDomanda('');
                            setNuovaFaqRisposta('');
                          }}
                          className="px-3 py-1.5 bg-zinc-900 hover:bg-black text-white rounded-lg text-xs font-bold cursor-pointer shrink-0"
                        >
                          + FAQ
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* VIP & GIOCATORI FAMOSI PRESENTI */}
                <div className="space-y-4 sm:col-span-2 bg-gradient-to-br from-zinc-900 via-zinc-950 to-black text-white border border-amber-400/50 rounded-2xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <label className="text-[#FFE600] text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                        <Star className="w-4 h-4 fill-[#FFE600] text-[#FFE600]" />
                        <span>VIP & Giocatori Famosi Presenti ({(eventForm.vipOspiti || []).length})</span>
                      </label>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Aggiungi schede complete con foto, ruolo/palmarès e bio per campioni e super star presenti all'evento.
                      </p>
                    </div>

                    {ospitiHallOfFame.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const ospId = e.target.value;
                          if (!ospId) return;
                          const osp = ospitiHallOfFame.find(x => x.id === ospId);
                          if (!osp) return;
                          const extraImgs = Array.isArray(osp.fotoGallery) ? osp.fotoGallery.filter(Boolean) : [];
                          const imported: VipOspiteEvento = {
                            id: `vip_${Date.now()}`,
                            nome: osp.nome,
                            ruoloTitolo: osp.ruoloTitolo || 'Ospite Speciale VIP',
                            squadraClub: osp.testoPassaggio || '',
                            presenza: osp.occasione || '',
                            descrizione: osp.descrizione || osp.testoIspirazione || '',
                            fotoUrl: osp.fotoUrl || extraImgs[0] || '',
                            fotoGallery: extraImgs,
                            inEvidenza: true
                          };
                          setEventForm(prev => ({
                            ...prev,
                            vipOspiti: [...(prev.vipOspiti || []), imported]
                          }));
                          showToast(`${osp.nome} importato/a dal Muro dei Famosi!`, "success");
                        }}
                        className="bg-zinc-900 border border-[#FFE600]/40 text-[#FFE600] rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        <option value="">⭐ Importa dal Muro dei Famosi...</option>
                        {ospitiHallOfFame.map(o => (
                          <option key={o.id} value={o.id}>
                            {o.nome} {o.ruoloTitolo ? `(${o.ruoloTitolo})` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Elenco Schede VIP già inserite */}
                  {(eventForm.vipOspiti || []).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(eventForm.vipOspiti || []).map((vip, vIdx) => (
                        <div key={vip.id || vIdx} className="bg-zinc-900/90 border border-white/10 rounded-2xl p-3 flex gap-3 items-start">
                          <div className="w-16 h-20 rounded-xl overflow-hidden bg-zinc-800 border border-amber-400/30 shrink-0 flex items-center justify-center">
                            {vip.fotoUrl ? (
                              <img src={vip.fotoUrl} alt={vip.nome} className="w-full h-full object-cover object-top" />
                            ) : (
                              <Star className="w-6 h-6 text-[#FFE600]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <h5 className="font-bold text-white text-xs truncate">{vip.nome}</h5>
                              {vip.inEvidenza && (
                                <span className="text-[9px] bg-[#FFE600] text-zinc-950 font-black px-1.5 py-0.5 rounded uppercase shrink-0">TOP</span>
                              )}
                            </div>
                            {vip.ruoloTitolo && (
                              <p className="text-[10.5px] font-semibold text-[#FFE600] truncate">{vip.ruoloTitolo}</p>
                            )}
                            {vip.squadraClub && (
                              <p className="text-[10px] text-zinc-400 truncate">{vip.squadraClub}</p>
                            )}
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={vIdx === 0}
                                onClick={() => {
                                  const next = [...(eventForm.vipOspiti || [])];
                                  [next[vIdx - 1], next[vIdx]] = [next[vIdx], next[vIdx - 1]];
                                  setEventForm(prev => ({ ...prev, vipOspiti: next }));
                                }}
                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 disabled:opacity-30 cursor-pointer"
                                title="Sposta prima"
                              >
                                <ChevronLeft className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={vIdx === (eventForm.vipOspiti?.length || 0) - 1}
                                onClick={() => {
                                  const next = [...(eventForm.vipOspiti || [])];
                                  [next[vIdx + 1], next[vIdx]] = [next[vIdx], next[vIdx + 1]];
                                  setEventForm(prev => ({ ...prev, vipOspiti: next }));
                                }}
                                className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 disabled:opacity-30 cursor-pointer"
                                title="Sposta dopo"
                              >
                                <ChevronRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVipIdx(vIdx);
                                  setVipDraft({
                                    nome: vip.nome || '',
                                    ruoloTitolo: vip.ruoloTitolo || '',
                                    squadraClub: vip.squadraClub || '',
                                    presenza: vip.presenza || '',
                                    descrizione: vip.descrizione || '',
                                    fotoUrl: vip.fotoUrl || '',
                                    fotoGallery: Array.isArray(vip.fotoGallery) ? vip.fotoGallery : [],
                                    inEvidenza: Boolean(vip.inEvidenza)
                                  });
                                }}
                                className="px-2 py-1 rounded bg-amber-400/20 hover:bg-amber-400/30 text-[#FFE600] text-[10px] font-bold cursor-pointer flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" /> Modifica
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingVipIdx === vIdx) setEditingVipIdx(null);
                                  setEventForm(prev => ({
                                    ...prev,
                                    vipOspiti: (prev.vipOspiti || []).filter((_, i) => i !== vIdx)
                                  }));
                                }}
                                className="p-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 cursor-pointer ml-auto"
                                title="Rimuovi VIP"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Form Aggiungi / Modifica Singola Scheda VIP */}
                  <div className="bg-zinc-900/70 border border-white/15 rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                        {editingVipIdx !== null ? `Modifica Scheda VIP: ${vipDraft.nome}` : '+ Aggiungi Nuovo VIP / Giocatore Famoso'}
                      </span>
                      {editingVipIdx !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVipIdx(null);
                            setVipDraft({ nome: '', ruoloTitolo: '', squadraClub: '', presenza: '', descrizione: '', fotoUrl: '', fotoGallery: [], inEvidenza: true });
                          }}
                          className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer"
                        >
                          Annulla modifica
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Nome e Cognome * (es. Caterina Bosetti)"
                        value={vipDraft.nome}
                        onChange={e => setVipDraft(d => ({ ...d, nome: e.target.value }))}
                        className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500 font-semibold"
                      />
                      <input
                        type="text"
                        placeholder="Titolo / Riconoscimento (es. Campionessa Olimpica)"
                        value={vipDraft.ruoloTitolo}
                        onChange={e => setVipDraft(d => ({ ...d, ruoloTitolo: e.target.value }))}
                        className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                      />
                      <input
                        type="text"
                        placeholder="Ruolo & Club (es. Schiacciatrice • Nazionale Italiana)"
                        value={vipDraft.squadraClub || ''}
                        onChange={e => setVipDraft(d => ({ ...d, squadraClub: e.target.value }))}
                        className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                      />
                      <input
                        type="text"
                        placeholder="Quando è presente / Attività (es. Tutta la settimana in campo)"
                        value={vipDraft.presenza || ''}
                        onChange={e => setVipDraft(d => ({ ...d, presenza: e.target.value }))}
                        className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                      />
                      <textarea
                        rows={2}
                        placeholder="Bio, palmarès o presentazione atleta per ragazzi e famiglie..."
                        value={vipDraft.descrizione || ''}
                        onChange={e => setVipDraft(d => ({ ...d, descrizione: e.target.value }))}
                        className="sm:col-span-2 bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                      />

                      {/* Foto Principale + Foto Extra del VIP */}
                      <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
                        {vipDraft.fotoUrl && (
                          <div className="relative w-12 h-14 rounded-lg overflow-hidden border border-[#FFE600]/60 bg-zinc-950 shrink-0">
                            <img src={vipDraft.fotoUrl} alt="Foto VIP" className="w-full h-full object-cover object-top" />
                            <button
                              type="button"
                              onClick={() => setVipDraft(d => ({ ...d, fotoUrl: '' }))}
                              className="absolute top-0 right-0 bg-red-600 text-white p-0.5 rounded-bl cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        )}
                        <label className="bg-[#FFE600] hover:bg-yellow-400 text-zinc-950 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0">
                          {uploadingVipPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                          <span>{vipDraft.fotoUrl ? 'Cambia Foto VIP' : 'Carica Foto VIP'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setUploadingVipPhoto(true);
                              try {
                                const url = await uploadCompressedEventImage(file, IMAGE_PRESETS.ATLETA, `eventi/vip_${Date.now()}.webp`);
                                setVipDraft(d => ({ ...d, fotoUrl: url }));
                                showToast("Foto VIP caricata!", "success");
                              } catch {
                                showToast("Errore caricamento foto VIP.", "error");
                              } finally {
                                setUploadingVipPhoto(false);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>

                        <label className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 border border-zinc-700">
                          <ImagePlus className="w-3.5 h-3.5 text-[#FFE600]" />
                          <span>+ Altre Foto ({(vipDraft.fotoGallery || []).length})</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={async (e) => {
                              const files = Array.from(e.target.files || []) as File[];
                              if (files.length === 0) return;
                              setUploadingVipPhoto(true);
                              const urls: string[] = [];
                              for (let i = 0; i < files.length; i++) {
                                try {
                                  const u = await uploadCompressedEventImage(files[i], IMAGE_PRESETS.CAROSELLO, `eventi/vipgal_${Date.now()}_${i}.webp`);
                                  if (u) urls.push(u);
                                } catch {}
                              }
                              if (urls.length > 0) {
                                setVipDraft(d => ({ ...d, fotoGallery: [...(d.fotoGallery || []), ...urls] }));
                                showToast(`${urls.length} foto aggiunte alla scheda VIP!`, "success");
                              }
                              setUploadingVipPhoto(false);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        <input
                          type="text"
                          placeholder="Oppure incolla URL foto (https://...)"
                          value={vipDraft.fotoUrl}
                          onChange={e => setVipDraft(d => ({ ...d, fotoUrl: e.target.value }))}
                          className="flex-1 min-w-[160px] bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                        />

                        <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer ml-auto">
                          <input
                            type="checkbox"
                            checked={Boolean(vipDraft.inEvidenza)}
                            onChange={e => setVipDraft(d => ({ ...d, inEvidenza: e.target.checked }))}
                            className="accent-[#FFE600] w-3.5 h-3.5"
                          />
                          <span>Top Guest</span>
                        </label>
                      </div>

                      {(vipDraft.fotoGallery || []).length > 0 && (
                        <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
                          {(vipDraft.fotoGallery || []).map((fg, fIdx) => (
                            <div key={fIdx} className="relative w-14 h-12 rounded-lg overflow-hidden border border-zinc-700 bg-zinc-950">
                              <img src={fg} alt={`VIP extra ${fIdx + 1}`} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => setVipDraft(d => ({
                                  ...d,
                                  fotoGallery: (d.fotoGallery || []).filter((_, i) => i !== fIdx)
                                }))}
                                className="absolute top-0 right-0 bg-red-600 text-white p-0.5 rounded-bl cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="sm:col-span-2 flex justify-end">
                        <button
                          type="button"
                          disabled={!vipDraft.nome.trim() || uploadingVipPhoto}
                          onClick={() => {
                            if (!vipDraft.nome.trim()) {
                              showToast("Inserisci almeno il nome del VIP!", "error");
                              return;
                            }
                            const nextItem: VipOspiteEvento = {
                              id: editingVipIdx !== null && eventForm.vipOspiti?.[editingVipIdx]
                                ? eventForm.vipOspiti[editingVipIdx].id
                                : `vip_${Date.now()}`,
                              ...vipDraft,
                              nome: vipDraft.nome.trim()
                            };
                            setEventForm(prev => {
                              const list = [...(prev.vipOspiti || [])];
                              if (editingVipIdx !== null && editingVipIdx < list.length) {
                                list[editingVipIdx] = nextItem;
                              } else {
                                list.push(nextItem);
                              }
                              return { ...prev, vipOspiti: list };
                            });
                            setEditingVipIdx(null);
                            setVipDraft({ nome: '', ruoloTitolo: '', squadraClub: '', presenza: '', descrizione: '', fotoUrl: '', fotoGallery: [], inEvidenza: true });
                            showToast("Scheda VIP aggiunta! Ricorda di cliccare Salva Modifiche.", "success");
                          }}
                          className="bg-[#FFE600] hover:bg-yellow-400 disabled:opacity-40 text-zinc-950 font-black px-4 py-2 rounded-xl text-xs uppercase tracking-wider cursor-pointer flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{editingVipIdx !== null ? 'Aggiorna Scheda VIP' : 'Aggiungi Scheda VIP'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* PDF Volantino / Modulo */}
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Volantino / Modulo PDF (Opzionale)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="https://... o carica un PDF dal pulsante a destra"
                      className="flex-1 min-w-0 bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900 truncate"
                      value={eventForm.pdfModuloCartaceoUrl || ''}
                      onChange={e => setEventForm({ ...eventForm, pdfModuloCartaceoUrl: e.target.value })}
                    />
                    <label className="bg-zinc-900 hover:bg-black text-white px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer text-xs font-medium shrink-0">
                      <Upload className="w-4 h-4 text-brand-yellow" /> Carica PDF
                      <input
                        type="file"
                        accept=".pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            showToast("Caricamento PDF in corso...", "info");
                            const url = await caricaFileSuStorage(file, `eventi/${Date.now()}_${file.name}`);
                            setEventForm({ 
                              ...eventForm, 
                              pdfModuloCartaceoUrl: url,
                              pdfModuloCartaceoNome: file.name
                            });
                            showToast("Documento PDF caricato!", "success");
                          } catch (err) {
                            showToast("Errore caricamento PDF.", "error");
                          }
                        }}
                      />
                    </label>
                  </div>
                  {eventForm.pdfModuloCartaceoUrl && (
                    <div className="flex items-center justify-between gap-2 p-2.5 bg-amber-500/10 border border-amber-500/25 rounded-xl text-xs text-zinc-800">
                      <div className="flex items-center gap-2 truncate">
                        <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="font-semibold truncate">{eventForm.pdfModuloCartaceoNome || 'Documento PDF allegato'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openPdfDocument(eventForm.pdfModuloCartaceoUrl!, eventForm.pdfModuloCartaceoNome)}
                          className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                        >
                          <Eye className="w-3.5 h-3.5" /> Apri PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventForm({ ...eventForm, pdfModuloCartaceoUrl: '', pdfModuloCartaceoNome: '' })}
                          className="px-2.5 py-1.5 text-red-600 hover:bg-red-100/60 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
                          title="Rimuovi allegato PDF"
                        >
                          Rimuovi
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Galleria Foto Scorse Edizioni (per il Carosello interno) */}
                <div className="space-y-2 sm:col-span-2 bg-zinc-50 border border-zinc-200 rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="text-zinc-800 text-xs font-bold uppercase flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-amber-500" />
                        <span>Foto Scorse Edizioni (Carosello Interno)</span>
                      </label>
                      <p className="text-[11px] text-zinc-500">
                        Carica più foto insieme (selezione multipla attiva). Puoi riordinarle con le frecce.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {uploadingGallery && galleryProgress && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                          <span>Caricamento {galleryProgress.current} di {galleryProgress.total}...</span>
                        </div>
                      )}

                      <label className={`bg-[#FFE600] hover:bg-yellow-400 text-zinc-950 px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer text-xs font-bold shadow-sm shrink-0 transition-all ${
                        uploadingGallery ? 'opacity-50 pointer-events-none' : ''
                      }`}>
                        <Plus className="w-3.5 h-3.5" /> Aggiungi Foto (Anche Multiple)
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || []) as File[];
                            if (files.length === 0) return;
                            
                            setUploadingGallery(true);
                            const uploadedUrls: string[] = [];
                            
                            for (let i = 0; i < files.length; i++) {
                              const f = files[i];
                              setGalleryProgress({ current: i + 1, total: files.length });
                              try {
                                const url = await uploadCompressedEventImage(f, IMAGE_PRESETS.CAROSELLO, `eventi/gallery_${Date.now()}_${i}.webp`);
                                if (url) uploadedUrls.push(url);
                              } catch (err) {
                                console.error("Errore upload file galleria:", err);
                              }
                            }
                            
                            if (uploadedUrls.length > 0) {
                              setEventForm(prev => {
                                const updatedList = [...(prev.fotoGallery || []), ...uploadedUrls];
                                return {
                                  ...prev,
                                  fotoGallery: updatedList,
                                  archivio: {
                                    ...(prev.archivio || { partecipanti: 0, etichettaEdizione: '', highlight: '', foto: [] }),
                                    foto: updatedList
                                  }
                                };
                              });
                              showToast(`${uploadedUrls.length} foto aggiunte! Ricorda di cliccare Salva Modifiche.`, "success");
                            } else {
                              showToast("Errore nel caricamento delle foto.", "error");
                            }
                            
                            setUploadingGallery(false);
                            setGalleryProgress(null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Incolla link manuale foto galleria */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Oppure incolla link foto galleria (https://...)"
                      className="flex-1 min-w-0 bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900"
                      value={nuovaGalleryUrl}
                      onChange={e => setNuovaGalleryUrl(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!nuovaGalleryUrl.trim()) return;
                        const cleanUrl = nuovaGalleryUrl.trim();
                        setEventForm(prev => {
                          const updatedList = [...(prev.fotoGallery || []), cleanUrl];
                          return {
                            ...prev,
                            fotoGallery: updatedList,
                            archivio: {
                              ...(prev.archivio || { partecipanti: 0, etichettaEdizione: '', highlight: '', foto: [] }),
                              foto: updatedList
                            }
                          };
                        });
                        setNuovaGalleryUrl('');
                      }}
                      className="px-3 py-2 bg-zinc-900 hover:bg-black text-white font-bold text-xs rounded-xl cursor-pointer shrink-0"
                    >
                      + Aggiungi Link
                    </button>
                  </div>

                  {/* Thumbnail gallery con controlli di riordino ed eliminazione */}
                  {eventForm.fotoGallery && eventForm.fotoGallery.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2">
                      {eventForm.fotoGallery.map((foto, idx) => (
                        <div key={idx} className="relative aspect-video rounded-xl overflow-hidden border border-zinc-300 group bg-zinc-950 shadow-sm">
                          <img src={foto} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                          
                          {/* Overlay con bottoni di riordino ed eliminazione */}
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between px-2">
                            {/* Sposta a sinistra */}
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                if (idx === 0) return;
                                const list = [...(eventForm.fotoGallery || [])];
                                const temp = list[idx - 1];
                                list[idx - 1] = list[idx];
                                list[idx] = temp;
                                setEventForm({
                                  ...eventForm,
                                  fotoGallery: list,
                                  archivio: {
                                    ...(eventForm.archivio || { partecipanti: 0, etichettaEdizione: '', highlight: '', foto: [] }),
                                    foto: list
                                  }
                                });
                              }}
                              className="p-1 rounded bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 cursor-pointer"
                              title="Sposta prima"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>

                            {/* Elimina */}
                            <button
                              type="button"
                              onClick={() => {
                                const updatedList = (eventForm.fotoGallery || []).filter((_, i) => i !== idx);
                                setEventForm({
                                  ...eventForm,
                                  fotoGallery: updatedList,
                                  archivio: {
                                    ...(eventForm.archivio || { partecipanti: 0, etichettaEdizione: '', highlight: '', foto: [] }),
                                    foto: updatedList
                                  }
                                });
                              }}
                              className="p-1 rounded bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                              title="Elimina foto"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>

                            {/* Sposta a destra */}
                            <button
                              type="button"
                              disabled={idx === (eventForm.fotoGallery?.length || 0) - 1}
                              onClick={() => {
                                if (idx === (eventForm.fotoGallery?.length || 0) - 1) return;
                                const list = [...(eventForm.fotoGallery || [])];
                                const temp = list[idx + 1];
                                list[idx + 1] = list[idx];
                                list[idx] = temp;
                                setEventForm({
                                  ...eventForm,
                                  fotoGallery: list,
                                  archivio: {
                                    ...(eventForm.archivio || { partecipanti: 0, etichettaEdizione: '', highlight: '', foto: [] }),
                                    foto: list
                                  }
                                });
                              }}
                              className="p-1 rounded bg-zinc-800 text-white hover:bg-zinc-700 disabled:opacity-30 cursor-pointer"
                              title="Sposta dopo"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="absolute bottom-1 left-1 bg-black/70 text-[9px] font-mono px-1 rounded text-zinc-300">
                            #{idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-4 text-xs text-zinc-400 border border-dashed border-zinc-300 rounded-xl">
                      Nessuna foto aggiunta. Clicca su "+ Aggiungi Foto" per selezionare una o più foto contemporaneamente.
                    </div>
                  )}
                </div>
              </div>

              {saveError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={savingEvent}
                  className="bg-zinc-200 hover:bg-zinc-300 disabled:opacity-50 text-zinc-700 font-medium px-4 py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={savingEvent || uploadingGallery || uploadingPosters}
                  className="bg-brand-yellow hover:bg-yellow-400 disabled:opacity-50 text-black font-bold px-5 py-2.5 rounded-xl text-xs cursor-pointer shadow flex items-center gap-2"
                >
                  {(savingEvent || uploadingGallery || uploadingPosters) && <Loader2 className="w-4 h-4 animate-spin text-black" />}
                  <span>
                    {uploadingGallery || uploadingPosters
                      ? 'Caricamento foto in corso...'
                      : savingEvent 
                        ? 'Salvataggio in corso...' 
                        : (editingId ? 'Salva Modifiche' : 'Pubblica Evento')
                    }
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
