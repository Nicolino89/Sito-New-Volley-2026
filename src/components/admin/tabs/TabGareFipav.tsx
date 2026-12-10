import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Trophy,
  RefreshCw,
  Plus,
  Trash2,
  Save,
  Check,
  Edit3,
  ExternalLink,
  MapPin,
  Clock,
  AlertCircle,
  Sparkles,
  Shield,
  X,
  Link as LinkIcon,
  EyeOff,
  CheckCircle2,
  ChevronRight,
  Code,
  FileText,
  Upload,
  AlertTriangle,
  Loader2
} from 'lucide-react';
import { 
  RosaSquadra, 
  PartitaCampionato, 
  RigaClassifica, 
  updateSquadraFipavData,
  updateProssimaGara,
  ProssimaGara,
  getGenereSquadra,
  sortSquadreByImportance,
  OFFICIAL_NVA_LOGO,
  getKnownTeamLogo,
  cleanTeamDisplayName
} from '../../../firebase-societa';
import TeamLogoBadge from '../../TeamLogoBadge';
import { scrapeFipavFullData, parseFipavHtml, sanitizeLuogoDisplay, mergePartite, computeFipavSyncDiff, FipavSyncDiff } from '../../../utils/fipavScraper';

interface PendingSyncPreview {
  mode: 'ALL' | 'ONLY_CLASSIFICA' | 'ONLY_GARE';
  sourceLabel: string;
  nextClassifica: RigaClassifica[];
  nextPartite: PartitaCampionato[];
  detectedUrl?: string;
  detectedPortaleName: string;
  targetTipoClassifica: 'FIPAV_SYNC' | 'LINK_ESTERNO' | 'DISABILITATA';
  diff: FipavSyncDiff;
}

interface LastSyncReport {
  teamId: string;
  teamName: string;
  modeLabel: string;
  timestamp: string;
  diff: FipavSyncDiff;
}


interface TabGareFipavProps {
  squadreAll: RosaSquadra[];
  loadAllData: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export default function TabGareFipav({
  squadreAll,
  loadAllData,
  showToast
}: TabGareFipavProps) {
  // Lista squadre ordinata rigorosamente per importanza/gerarchia ed età
  const sortedSquadre = React.useMemo(() => {
    return sortSquadreByImportance(squadreAll || []);
  }, [squadreAll]);

  // Selected Team (default sulla prima squadra in ordine di importanza, es. Serie D)
  const [selectedTeamId, setSelectedTeamId] = useState<string>(() => {
    const sorted = sortSquadreByImportance(squadreAll || []);
    return sorted[0]?.id || '';
  });
  const activeTeam = sortedSquadre.find(s => s.id === selectedTeamId) || sortedSquadre[0];

  // Active Sub Tab in this section (Partite vs Classifica)
  const [activeSection, setActiveSection] = useState<'partite' | 'classifica'>('partite');

  // Classification Mode per Team: 'FIPAV_SYNC' | 'LINK_ESTERNO' | 'DISABILITATA'
  const [tipoClassifica, setTipoClassifica] = useState<'FIPAV_SYNC' | 'LINK_ESTERNO' | 'DISABILITATA'>('FIPAV_SYNC');
  const [linkEsterno, setLinkEsterno] = useState<string>('');
  const [nomePortaleEsterno, setNomePortaleEsterno] = useState<string>('Portale Ufficiale FIPAV / Comitato');

  // Local States
  const [fipavUrl, setFipavUrl] = useState<string>('');
  const [nomeVisualizzatoGare, setNomeVisualizzatoGare] = useState<string>('');
  const [squadraFipavUfficiale, setSquadraFipavUfficiale] = useState<string>('');
  const [partite, setPartite] = useState<PartitaCampionato[]>([]);
  const [classifica, setClassifica] = useState<RigaClassifica[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Match Modal / Edit State
  const [editingMatch, setEditingMatch] = useState<PartitaCampionato | null>(null);
  const [isNewMatch, setIsNewMatch] = useState(false);

  // HTML Paste / File Upload Modal State
  const [showHtmlPaste, setShowHtmlPaste] = useState(false);
  const [pastedHtml, setPastedHtml] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isImportingHtml, setIsImportingHtml] = useState(false);
  const [isDragOverSource, setIsDragOverSource] = useState(false);
  const [pendingPreview, setPendingPreview] = useState<PendingSyncPreview | null>(null);
  const [lastSyncReport, setLastSyncReport] = useState<LastSyncReport | null>(null);

  const closePasteModal = () => {
    setShowHtmlPaste(false);
    setPastedHtml('');
    setUploadedFileName(null);
    setIsDragOverSource(false);
    setPendingPreview(null);
  };

  const handleLoadSourceFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    const validExt = lowerName.endsWith('.html') || lowerName.endsWith('.htm') || lowerName.endsWith('.txt');
    const validMime = file.type.startsWith('text/') || file.type === 'application/xhtml+xml' || file.type === '';
    if (!validExt && !validMime) {
      showToast("Seleziona un file sorgente .html, .htm o .txt valido.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast("Il file supera il limite massimo di 10 MB.", "error");
      return;
    }
    try {
      setIsReadingFile(true);
      const buffer = await file.arrayBuffer();
      let decoded = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
      if (decoded.includes('\uFFFD')) {
        decoded = new TextDecoder('windows-1252').decode(buffer);
      }
      decoded = decoded.replace(/^\uFEFF/, '');
      if (!decoded.trim()) {
        showToast("Il file selezionato è vuoto.", "error");
        return;
      }
      setPastedHtml(decoded);
      setUploadedFileName(file.name);
      showToast(`File "${file.name}" caricato (${decoded.length.toLocaleString('it-IT')} caratteri).`, "success");
    } catch (err: any) {
      console.error("Errore lettura file sorgente:", err);
      showToast("Impossibile leggere il file selezionato: " + (err?.message || ''), "error");
    } finally {
      setIsReadingFile(false);
    }
  };

  // Sync state when active team changes
  useEffect(() => {
    if (activeTeam) {
      setFipavUrl(activeTeam.fipav_url || '');
      setPartite(activeTeam.partite || []);
      setClassifica(activeTeam.classifica || []);
      setNomeVisualizzatoGare(activeTeam.nome_visualizzato_gare || activeTeam.nome_squadra || '');
      setSquadraFipavUfficiale(activeTeam.squadra_fipav_ufficiale || '');
      
      const tc = (activeTeam as any).tipo_classifica || (activeTeam.fipav_url ? 'FIPAV_SYNC' : 'LINK_ESTERNO');
      setTipoClassifica(tc);
      setLinkEsterno((activeTeam as any).link_esterno_classifica || activeTeam.fipav_url || '');
      setNomePortaleEsterno((activeTeam as any).nome_portale_esterno || 'Portale Ufficiale FIPAV / CSI');
      setPendingPreview(null);
    }
  }, [activeTeam?.id]);

  useEffect(() => {
    if (editingMatch || showHtmlPaste) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [editingMatch, showHtmlPaste]);

  // Handle selecting which team in the standings is the official club team
  const handleSelectOfficialTeam = async (teamName: string) => {
    if (!activeTeam) return;
    setSquadraFipavUfficiale(teamName);
    const updatedClassifica = classifica.map(row => ({
      ...row,
      isMyTeam: row.squadra.toLowerCase().trim() === teamName.toLowerCase().trim()
    }));
    setClassifica(updatedClassifica);

    try {
      await updateSquadraFipavData(activeTeam.id, {
        squadra_fipav_ufficiale: teamName,
        nome_visualizzato_gare: nomeVisualizzatoGare || activeTeam.nome_squadra,
        classifica: updatedClassifica
      });
      showToast(`Impostata "${teamName}" come squadra societaria in classifica!`, "success");
    } catch (e) {
      console.error(e);
      showToast("Errore durante l'aggiornamento della squadra", "error");
    }
  };

  const getModeLabel = (mode: 'ALL' | 'ONLY_CLASSIFICA' | 'ONLY_GARE') => {
    if (mode === 'ONLY_GARE') return 'Solo Gare';
    if (mode === 'ONLY_CLASSIFICA') return 'Solo Classifica';
    return 'Aggiorna Tutto';
  };

  // Prepara l'anteprima diff prima di scrivere su Firestore
  const prepareSyncPreview = (params: {
    mode: 'ALL' | 'ONLY_CLASSIFICA' | 'ONLY_GARE';
    sourceLabel: string;
    parsedClassifica: RigaClassifica[];
    parsedPartite: PartitaCampionato[];
    detectedUrl?: string;
  }) => {
    const { mode, sourceLabel, parsedClassifica, parsedPartite, detectedUrl } = params;

    if (detectedUrl) {
      if (!fipavUrl) setFipavUrl(detectedUrl);
      if (!linkEsterno) setLinkEsterno(detectedUrl);
      if (detectedUrl.includes('centrosportivoitaliano.it')) {
        setNomePortaleEsterno('Portale Ufficiale CSI Live');
      }
    }

    const detectedPortaleName = detectedUrl?.includes('centrosportivoitaliano.it')
      ? 'Portale Ufficiale CSI Live'
      : ((activeTeam as any).nome_portale_esterno || nomePortaleEsterno || 'Portale Ufficiale FIPAV / CSI');

    const nextPartite = mode === 'ONLY_CLASSIFICA'
      ? (partite || [])
      : mergePartite(partite, parsedPartite);

    const nextClassifica = mode === 'ONLY_GARE'
      ? (activeTeam.classifica || classifica || [])
      : (parsedClassifica.length > 0 ? parsedClassifica : classifica);

    const currentTipo = (activeTeam as any).tipo_classifica || tipoClassifica;
    const targetTipoClassifica: 'FIPAV_SYNC' | 'LINK_ESTERNO' | 'DISABILITATA' =
      mode === 'ONLY_GARE'
        ? ((activeTeam as any).tipo_classifica || tipoClassifica || 'LINK_ESTERNO')
        : mode === 'ONLY_CLASSIFICA'
          ? 'FIPAV_SYNC'
          : ((currentTipo === 'LINK_ESTERNO' || currentTipo === 'DISABILITATA') ? currentTipo : 'FIPAV_SYNC');

    const diff = computeFipavSyncDiff({
      mode,
      prevPartite: partite || [],
      nextPartite,
      prevClassifica: classifica || [],
      nextClassifica,
      parsedMatchesCount: parsedPartite.length,
      parsedStandingsCount: parsedClassifica.length,
      officialTeamName: squadraFipavUfficiale
    });

    setPendingPreview({
      mode,
      sourceLabel,
      nextClassifica,
      nextPartite,
      detectedUrl,
      detectedPortaleName,
      targetTipoClassifica,
      diff
    });
    setShowHtmlPaste(true);
  };

  // Applica definitivamente la sincronizzazione confermata su Firestore
  const handleConfirmSyncPreview = async () => {
    if (!pendingPreview || !activeTeam || isImportingHtml) return;
    const {
      mode,
      nextClassifica,
      nextPartite,
      detectedUrl,
      detectedPortaleName,
      targetTipoClassifica,
      diff
    } = pendingPreview;

    try {
      setIsImportingHtml(true);

      if (mode !== 'ONLY_CLASSIFICA') setPartite(nextPartite);
      if (mode !== 'ONLY_GARE') setClassifica(nextClassifica);

      await updateSquadraFipavData(activeTeam.id, {
        fipav_url: fipavUrl || detectedUrl || activeTeam.fipav_url,
        nome_visualizzato_gare: nomeVisualizzatoGare || activeTeam.nome_squadra,
        squadra_fipav_ufficiale: squadraFipavUfficiale,
        classifica: nextClassifica,
        partite: nextPartite,
        tipo_classifica: targetTipoClassifica,
        link_esterno_classifica: linkEsterno || fipavUrl || detectedUrl || activeTeam.fipav_url,
        nome_portale_esterno: detectedPortaleName
      } as any);

      if (mode !== 'ONLY_GARE') {
        const upcoming = nextPartite.find(p => !p.terminata);
        if (upcoming && activeTeam.nome_squadra.toLowerCase().includes('serie d')) {
          const isMaschile = getGenereSquadra(activeTeam) === 'M';
          await updateProssimaGara({
            id: isMaschile ? 'serie_d_maschile' : 'serie_d_femminile',
            categoria: isMaschile ? 'Serie D Maschile' : 'Serie D Femminile',
            avversario: cleanTeamDisplayName(upcoming.avversario),
            data_ora: `${upcoming.data} ${upcoming.ora}`,
            luogo: upcoming.luogo || 'Impianto NVA, Forlì',
            link_mappa: upcoming.link_mappa || '',
            giornata: upcoming.giornata,
            casa: upcoming.casa,
            punti_nva: null,
            punti_avversario: null,
            logo_avversario: upcoming.logo_avversario || getKnownTeamLogo(upcoming.avversario) || '',
            logo_casa: upcoming.casa ? OFFICIAL_NVA_LOGO : (upcoming.logo_casa || upcoming.logo_avversario || getKnownTeamLogo(upcoming.avversario) || ''),
            logo_nva: OFFICIAL_NVA_LOGO
          });
        }
      }

      await loadAllData();
      const modeLabel = getModeLabel(mode);
      setLastSyncReport({
        teamId: activeTeam.id,
        teamName: activeTeam.nome_squadra,
        modeLabel,
        timestamp: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
        diff
      });
      closePasteModal();

      if (!diff.hasChanges) {
        showToast("Nessuna modifica: sito già allineato alla FIPAV.", "info");
      } else {
        const shortPreview = diff.summaryLines.slice(0, 2).join(' • ');
        const extraCount = diff.summaryLines.length > 2 ? ` (+${diff.summaryLines.length - 2} altre)` : '';
        showToast(`Sync (${modeLabel}) applicata: ${shortPreview}${extraCount}`, "success");
      }
    } catch (err: any) {
      console.error(err);
      showToast(`Errore salvataggio sync: ${err?.message || 'verifica connessione'}`, "error");
    } finally {
      setIsImportingHtml(false);
    }
  };

  // Handle 1-Click FIPAV Scraping & Preview
  const handleSyncFipav = async () => {
    if (!fipavUrl || !fipavUrl.startsWith('http')) {
      showToast("Inserisci un URL valido che inizi con http:// o https://", "error");
      return;
    }

    try {
      setIsSyncing(true);
      showToast(`Scaricamento dati FIPAV in corso per ${activeTeam.nome_squadra}...`, "info");

      const res = await scrapeFipavFullData(fipavUrl, activeTeam.nome_squadra, squadraFipavUfficiale);

      prepareSyncPreview({
        mode: 'ALL',
        sourceLabel: fipavUrl,
        parsedClassifica: res.classifica,
        parsedPartite: res.partite,
        detectedUrl: fipavUrl
      });
    } catch (err: any) {
      console.error(err);
      showToast(err.message || "Errore durante la sincronizzazione da FIPAV.", "error");
    } finally {
      setIsSyncing(false);
    }
  };

  // Handle Pasted HTML / Source File Extraction -> Prepara Anteprima Diff
  const handleImportPastedHtml = (mode: 'ALL' | 'ONLY_CLASSIFICA' | 'ONLY_GARE' = 'ALL') => {
    if (isImportingHtml) return;
    if (!pastedHtml.trim()) {
      showToast("Incolla prima il codice sorgente o carica il file della pagina FIPAV o CSI.", "error");
      return;
    }
    try {
      const res = parseFipavHtml(pastedHtml, activeTeam.nome_squadra, squadraFipavUfficiale);
      if (res.classifica.length === 0 && res.partite.length === 0) {
        showToast("Nessun dato riconosciuto nel testo incollato. Assicurati di copiare la pagina o la tabella del campionato (FIPAV o CSI).", "error");
        return;
      }

      if (mode === 'ONLY_GARE' && res.partite.length === 0) {
        showToast("Nessuna gara trovata nel sorgente. Se vuoi aggiornare la classifica, usa 'Aggiorna Solo Classifica'.", "error");
        return;
      }
      if (mode === 'ONLY_CLASSIFICA' && res.classifica.length === 0) {
        showToast("Nessuna classifica trovata nel sorgente. Se vuoi aggiornare anche le gare, clicca 'Aggiorna Tutto'.", "error");
        return;
      }

      prepareSyncPreview({
        mode,
        sourceLabel: uploadedFileName ? `File: ${uploadedFileName}` : 'Sorgente HTML incollato',
        parsedClassifica: res.classifica,
        parsedPartite: res.partite,
        detectedUrl: res.detectedUrl
      });
    } catch (err: any) {
      showToast(`Errore parsing: ${err.message}`, "error");
    }
  };

  // Save Classification Configuration (Link Esterno / Disabilitata / FIPAV)
  const handleSaveClassificaConfig = async () => {
    if (!activeTeam) return;
    try {
      setIsSaving(true);
      await updateSquadraFipavData(activeTeam.id, {
        fipav_url: fipavUrl,
        nome_visualizzato_gare: nomeVisualizzatoGare || activeTeam.nome_squadra,
        squadra_fipav_ufficiale: squadraFipavUfficiale,
        tipo_classifica: tipoClassifica,
        link_esterno_classifica: linkEsterno,
        nome_portale_esterno: nomePortaleEsterno,
        classifica,
        partite
      } as any);

      await loadAllData();
      showToast("Impostazioni salvate con successo!", "success");
    } catch (e) {
      console.error(e);
      showToast("Errore durante il salvataggio.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Match management: Save directly to Firestore in 1 single click
  const handleSaveMatchModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMatch || !activeTeam) return;
    if (!editingMatch.avversario.trim()) {
      showToast("Inserisci il nome della squadra avversaria.", "error");
      return;
    }

    try {
      let updatedList = [...partite];
      if (isNewMatch) {
        updatedList.push(editingMatch);
      } else {
        updatedList = updatedList.map(p => p.id === editingMatch.id ? editingMatch : p);
      }

      setPartite(updatedList);
      setEditingMatch(null);
      setIsNewMatch(false);

      // Direct write to Firestore
      await updateSquadraFipavData(activeTeam.id, {
        fipav_url: fipavUrl,
        classifica,
        partite: updatedList
      });

      // Update Prossima Gara if next unplayed match changed on Serie D
      const upcoming = updatedList.find(p => !p.terminata);
      if (upcoming && activeTeam.nome_squadra.toLowerCase().includes('serie d')) {
        const isMaschile = getGenereSquadra(activeTeam) === 'M';
        const payload: ProssimaGara = {
          id: isMaschile ? 'serie_d_maschile' : 'serie_d_femminile',
          categoria: isMaschile ? 'Serie D Maschile' : 'Serie D Femminile',
          avversario: upcoming.avversario,
          data_ora: `${upcoming.data} ${upcoming.ora}`,
          luogo: upcoming.luogo || 'Impianto NVA, Forlì',
          link_mappa: upcoming.link_mappa || '',
          giornata: upcoming.giornata,
          casa: upcoming.casa,
          punti_nva: null,
          punti_avversario: null
        };
        await updateProssimaGara(payload);
      }

      await loadAllData();
      showToast(isNewMatch ? "Nuova gara pubblicata con successo!" : "Dati gara aggiornati!", "success");
    } catch (err) {
      console.error(err);
      showToast("Errore durante il salvataggio della partita.", "error");
    }
  };

  // Match management: Delete match
  const handleDeleteMatch = async (matchId: string) => {
    if (!confirm("Sei sicuro di voler eliminare questa partita dal calendario?")) return;
    try {
      const updatedList = partite.filter(p => p.id !== matchId);
      setPartite(updatedList);

      await updateSquadraFipavData(activeTeam.id, {
        fipav_url: fipavUrl,
        classifica,
        partite: updatedList
      });

      await loadAllData();
      showToast("Partita eliminata dal calendario.", "info");
    } catch (e) {
      showToast("Errore durante l'eliminazione della partita.", "error");
    }
  };

  // Match management: Quick Result Toggle
  const handleQuickResultChange = async (matchId: string, setNva: number | null, setAvversario: number | null, terminata: boolean) => {
    const updatedList = partite.map(p => {
      if (p.id === matchId) {
        return {
          ...p,
          setNva,
          setAvversario,
          risultato: terminata 
            ? (p.casa ? `${setNva ?? 3} - ${setAvversario ?? 0}` : `${setAvversario ?? 0} - ${setNva ?? 3}`) 
            : '',
          terminata
        };
      }
      return p;
    });

    setPartite(updatedList);
    try {
      await updateSquadraFipavData(activeTeam.id, {
        fipav_url: fipavUrl,
        classifica,
        partite: updatedList
      });

      // Aggiorna anche la Prossima Gara sulla Home se la prima gara è terminata
      const upcoming = updatedList.find(p => !p.terminata);
      if (upcoming && activeTeam.nome_squadra.toLowerCase().includes('serie d')) {
        const isMaschile = getGenereSquadra(activeTeam) === 'M';
        const payload: ProssimaGara = {
          id: isMaschile ? 'serie_d_maschile' : 'serie_d_femminile',
          categoria: isMaschile ? 'Serie D Maschile' : 'Serie D Femminile',
          avversario: upcoming.avversario,
          data_ora: `${upcoming.data} ${upcoming.ora}`,
          luogo: upcoming.luogo || 'Impianto NVA, Forlì',
          link_mappa: upcoming.link_mappa || '',
          giornata: upcoming.giornata,
          casa: upcoming.casa,
          punti_nva: null,
          punti_avversario: null
        };
        await updateProssimaGara(payload);
      }

      await loadAllData();
      showToast("Risultato gara e Prossima Partita sulla Home aggiornati!", "success");
    } catch (e) {
      showToast("Errore aggiornamento risultato.", "error");
    }
  };

  // Helper to open new match modal
  const handleOpenNewMatch = () => {
    setIsNewMatch(true);
    setEditingMatch({
      id: `p_manual_${Date.now()}`,
      giornata: `${partite.length + 1}ª Giornata`,
      data: new Date().toLocaleDateString('it-IT'),
      ora: '20:30',
      avversario: '',
      casa: true,
      luogo: 'Impianto NVA, Forlì',
      risultato: '',
      setNva: null,
      setAvversario: null,
      parzialiSet: '',
      terminata: false
    });
  };

  return (
    <div className="space-y-6 animate-fade-in text-sm font-sans" id="admin-tab-gare-fipav">
      
      {/* ========================================================================= */}
      {/* SELETTORE SQUADRA GRANDE E BEN VISIBILE */}
      {/* ========================================================================= */}
      <div className="bg-white border border-zinc-200 p-6 rounded-2xl shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-zinc-100 pb-3">
          <div>
            <div className="flex items-center gap-2 text-amber-600 font-bold text-xs uppercase tracking-wider">
              <Trophy className="w-4 h-4" />
              <span>Gestione Campionati, Gare & Classifiche</span>
            </div>
            <h3 className="text-xl font-bold text-zinc-950 mt-1">
              Scegli la Squadra da Amministrare
            </h3>
            <p className="text-xs text-zinc-500">
              Seleziona la squadra su cui vuoi caricare le partite o impostare la classifica.
            </p>
          </div>
        </div>

        {/* Big Team Selection Pills / Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pt-1">
          {sortedSquadre.map(sq => {
            const isSelected = sq.id === selectedTeamId;
            const gender = getGenereSquadra(sq);
            const matchesCount = sq.partite?.length || 0;
            const standingsCount = sq.classifica?.length || 0;

            return (
              <button
                key={sq.id}
                onClick={() => setSelectedTeamId(sq.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between space-y-2.5 relative ${
                  isSelected 
                    ? 'bg-zinc-900 text-white border-brand-yellow ring-2 ring-brand-yellow shadow-md' 
                    : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      gender === 'F' 
                        ? isSelected ? 'bg-pink-900/80 text-pink-200' : 'bg-pink-100 text-pink-800'
                        : gender === 'MISTO'
                          ? isSelected ? 'bg-purple-900/80 text-purple-200' : 'bg-purple-100 text-purple-800'
                          : isSelected ? 'bg-blue-900/80 text-blue-200' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {gender === 'F' ? '♀ Femminile' : gender === 'MISTO' ? '👥 Misto' : '♂ Maschile'}
                    </span>
                    <span className={`text-[10px] font-mono ${isSelected ? 'text-zinc-400' : 'text-zinc-500'}`}>
                      {sq.stagione}
                    </span>
                  </div>

                  <h4 className="font-bold text-sm leading-snug truncate">
                    {sq.nome_squadra}
                  </h4>
                  <p className={`text-xs truncate ${isSelected ? 'text-zinc-300' : 'text-zinc-500'}`}>
                    {sq.campionato}
                  </p>
                </div>

                <div className={`flex items-center justify-between text-[11px] pt-2 border-t ${
                  isSelected ? 'border-zinc-800 text-brand-yellow' : 'border-zinc-200 text-zinc-600'
                }`}>
                  <span>📅 {matchesCount} Gare</span>
                  <span>🏆 {standingsCount} Squadre</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activeTeam && (
        <div className="space-y-6">

          {/* ========================================================================= */}
          {/* HEADER SQUADRA SELEZIONATA & MODALITÀ CLASSIFICA */}
          {/* ========================================================================= */}
          <div className="bg-white border border-zinc-200 p-6 rounded-2xl shadow-sm space-y-5">
            <div className="border-b border-zinc-100 pb-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div>
                <span className="text-xs font-bold text-amber-600 uppercase tracking-wide">
                  Configurazione per:
                </span>
                <h3 className="text-2xl font-bold text-zinc-950">
                  {activeTeam.nome_squadra}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Campionato: <b className="text-zinc-700">{activeTeam.campionato}</b> • Stagione {activeTeam.stagione}
                </p>
              </div>

              {/* Navigation Tabs: Partite vs Classifica */}
              <div className="flex gap-1.5 bg-zinc-100 p-1.5 rounded-xl border border-zinc-200">
                <button
                  onClick={() => setActiveSection('partite')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-2 cursor-pointer ${
                    activeSection === 'partite'
                      ? 'bg-brand-yellow text-black shadow-sm font-black'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  <Calendar className="w-4 h-4" />
                  Calendario Gare ({partite.length})
                </button>
                <button
                  onClick={() => setActiveSection('classifica')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold uppercase transition-all flex items-center gap-2 cursor-pointer ${
                    activeSection === 'classifica'
                      ? 'bg-brand-yellow text-black shadow-sm font-black'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  <Trophy className="w-4 h-4" />
                  Classifica & Impostazioni
                </button>
              </div>
            </div>

            {/* RIEPILOGO DETTAGLIATO POST-SINCRONIZZAZIONE (Punto 4) */}
            {lastSyncReport && lastSyncReport.teamId === activeTeam.id && (
              <div
                data-testid="fipav-post-sync-summary"
                className={`rounded-2xl p-4 border shadow-sm space-y-2.5 ${
                  lastSyncReport.diff.hasChanges
                    ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-50'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className={`w-4 h-4 shrink-0 ${lastSyncReport.diff.hasChanges ? 'text-emerald-400' : 'text-zinc-400'}`} />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider">
                        Riepilogo Sync ({lastSyncReport.modeLabel}) • {lastSyncReport.timestamp}
                      </p>
                      <p className="text-[11px] opacity-80">
                        {lastSyncReport.diff.hasChanges
                          ? `${lastSyncReport.diff.matchChanges.length} variazioni gare • ${lastSyncReport.diff.standingsChanges.length} variazioni classifica`
                          : 'Nessuna modifica: sito già allineato alla FIPAV'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastSyncReport(null)}
                    className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                    title="Chiudi riepilogo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {lastSyncReport.diff.summaryLines.length > 0 && (
                  <ul className="space-y-1 text-xs font-mono bg-black/30 rounded-xl p-3 max-h-48 overflow-y-auto border border-white/10">
                    {lastSyncReport.diff.summaryLines.map((line, i) => (
                      <li key={i} className="leading-relaxed">
                        • {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* ========================================================================= */}
            {/* SEZIONE 1: CALENDARIO GARE */}
            {/* ========================================================================= */}
            {activeSection === 'partite' && (
              <div className="space-y-5">
                
                {/* Top Action Bar for Matches */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50 p-4 rounded-xl border border-zinc-200">
                  <div>
                    <h4 className="font-bold text-zinc-950 text-sm">
                      Calendario Incontri & Risultati
                    </h4>
                    <p className="text-xs text-zinc-500">
                      Aggiungi le partite a mano con salvataggio diretto o sincronizza l'intero campionato dal link FIPAV.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowHtmlPaste(true)}
                      className="bg-zinc-900 hover:bg-black text-brand-yellow font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow border border-zinc-750 cursor-pointer transition-all"
                      title="Sincronizza calendario e classifica incollando il codice sorgente FIPAV o CSI"
                    >
                      <Code className="w-4 h-4 text-brand-yellow" />
                      <span>📋 Sincronizza / Incolla da FIPAV o CSI</span>
                    </button>

                    <button
                      onClick={handleOpenNewMatch}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer transition-all"
                    >
                      <Plus className="w-4 h-4" /> + Aggiungi Nuova Gara
                    </button>
                  </div>
                </div>

                {/* Match List */}
                {partite.length === 0 ? (
                  <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-10 text-center space-y-3">
                    <Calendar className="w-10 h-10 text-zinc-300 mx-auto" />
                    <p className="font-bold text-zinc-700 text-sm">Nessuna partita in calendario per questa squadra</p>
                    <p className="text-xs text-zinc-500">
                      Clicca su <b>"+ Aggiungi Nuova Gara"</b> oppure vai nella scheda Classifica per sincronizzare da FIPAV.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3">
                    {partite.map((match, idx) => {
                      const isWon = match.terminata && (match.setNva ?? 0) > (match.setAvversario ?? 0);
                      return (
                        <div
                          key={match.id || idx}
                          className={`bg-white border rounded-xl p-4 shadow-sm transition-all flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative overflow-hidden ${
                            match.terminata 
                              ? isWon ? 'border-emerald-300 bg-emerald-50/20' : 'border-rose-300 bg-rose-50/20'
                              : 'border-zinc-200 hover:border-zinc-300'
                          }`}
                        >
                          {/* Casa/Trasferta Indicator Bar */}
                          <div className={`absolute top-0 left-0 w-1.5 h-full ${match.casa ? 'bg-brand-yellow' : 'bg-zinc-400'}`} />

                          {/* Match Details */}
                          <div className="flex-1 pl-3 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="bg-zinc-900 text-brand-yellow font-bold text-[10px] px-2 py-0.5 rounded">
                                {match.giornata || `${idx + 1}ª Giornata`}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                match.casa ? 'bg-amber-100 text-amber-900' : 'bg-zinc-100 text-zinc-700'
                              }`}>
                                {match.casa ? 'In Casa' : 'Trasferta'}
                              </span>
                              <span className="text-zinc-500 text-xs">
                                📅 {match.data} ⏰ {match.ora || '20:30'}
                              </span>
                            </div>

                            <h4 className="text-base font-bold uppercase text-zinc-950 pt-0.5">
                              {match.casa 
                                ? `${nomeVisualizzatoGare || activeTeam.nome_squadra || 'NVA'} vs ${match.avversario}` 
                                : `${match.avversario} vs ${nomeVisualizzatoGare || activeTeam.nome_squadra || 'NVA'}`}
                            </h4>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 pt-0.5">
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-zinc-400" /> {sanitizeLuogoDisplay(match.luogo, match.casa)}
                              </span>
                              {match.parzialiSet && (
                                <span className="bg-zinc-100 text-zinc-800 px-2 py-0.5 rounded font-mono text-[11px] font-semibold">
                                  Set: {match.parzialiSet}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Score & Quick Controls */}
                          <div className="flex flex-wrap items-center gap-2.5 self-end md:self-center shrink-0">
                            
                            {/* Score Display */}
                            <div className="bg-zinc-900 text-brand-yellow px-3.5 py-1.5 rounded-xl font-bold text-sm min-w-[65px] text-center">
                              {match.terminata 
                                ? (match.casa ? `${match.setNva ?? 0} - ${match.setAvversario ?? 0}` : `${match.setAvversario ?? 0} - ${match.setNva ?? 0}`) 
                                : 'VS'}
                            </div>

                            {/* Status Toggle Button */}
                            <button
                              onClick={() => {
                                if (match.terminata) {
                                  handleQuickResultChange(match.id, null, null, false);
                                } else {
                                  handleQuickResultChange(match.id, 3, 0, true);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                                match.terminata
                                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                  : 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                              }`}
                            >
                              {match.terminata ? '✓ Disputata' : '⏳ Da Giocare'}
                            </button>

                            {/* Edit Match Button */}
                            <button
                              onClick={() => {
                                setIsNewMatch(false);
                                setEditingMatch(match);
                              }}
                              className="bg-zinc-100 hover:bg-zinc-200 text-zinc-700 p-2 rounded-xl transition-colors cursor-pointer"
                              title="Modifica gara"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>

                            {/* Delete Match Button */}
                            <button
                              onClick={() => handleDeleteMatch(match.id)}
                              className="bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 p-2 rounded-xl transition-colors cursor-pointer"
                              title="Elimina partita"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ========================================================================= */}
            {/* SEZIONE 2: MODALITÀ CLASSIFICA (FIPAV SYNC vs LINK ESTERNO vs DISATTIVA) */}
            {/* ========================================================================= */}
            {activeSection === 'classifica' && (
              <div className="space-y-6">
                
                {/* 3-Way Mode Selection Box */}
                <div className="bg-zinc-50 border border-zinc-200 p-5 rounded-2xl space-y-4">
                  <h4 className="font-bold text-zinc-950 text-sm">
                    Come vuoi gestire la Classifica per {activeTeam.nome_squadra}?
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Mode 1: FIPAV Sync */}
                    <label className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                      tipoClassifica === 'FIPAV_SYNC'
                        ? 'border-brand-yellow bg-white shadow-sm ring-1 ring-brand-yellow'
                        : 'border-zinc-200 bg-white/70 hover:border-zinc-300'
                    }`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="tipoClassifica"
                          checked={tipoClassifica === 'FIPAV_SYNC'}
                          onChange={() => setTipoClassifica('FIPAV_SYNC')}
                          className="text-amber-500"
                        />
                        <span className="font-bold text-zinc-900 text-xs uppercase">⚡ Sincronizzazione FIPAV / CSI</span>
                      </div>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        Incolla il link o il sorgente della scheda campionato FIPAV o CSI e carica classifica e calendario in 1 click.
                      </p>
                    </label>

                    {/* Mode 2: Link Esterno */}
                    <label className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                      tipoClassifica === 'LINK_ESTERNO'
                        ? 'border-brand-yellow bg-white shadow-sm ring-1 ring-brand-yellow'
                        : 'border-zinc-200 bg-white/70 hover:border-zinc-300'
                    }`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="tipoClassifica"
                          checked={tipoClassifica === 'LINK_ESTERNO'}
                          onChange={() => setTipoClassifica('LINK_ESTERNO')}
                          className="text-amber-500"
                        />
                        <span className="font-bold text-zinc-900 text-xs uppercase">🌐 Link Esterno / Comitato</span>
                      </div>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        Zero fatica per giovanili: mostra un bel pulsante che rimanda al portale ufficiale (CSI, UISP, FIPAV).
                      </p>
                    </label>

                    {/* Mode 3: Disabilitata */}
                    <label className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                      tipoClassifica === 'DISABILITATA'
                        ? 'border-brand-yellow bg-white shadow-sm ring-1 ring-brand-yellow'
                        : 'border-zinc-200 bg-white/70 hover:border-zinc-300'
                    }`}>
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="tipoClassifica"
                          checked={tipoClassifica === 'DISABILITATA'}
                          onChange={() => setTipoClassifica('DISABILITATA')}
                          className="text-amber-500"
                        />
                        <span className="font-bold text-zinc-900 text-xs uppercase">🚫 Disattiva Classifica</span>
                      </div>
                      <p className="text-xs text-zinc-500 leading-relaxed">
                        Per Minivolley o raduni: nasconde la scheda classifica dalla pagina pubblica di questa squadra.
                      </p>
                    </label>
                  </div>
                </div>

                {/* --- OPZIONE 1: FIPAV / CSI SYNC PANEL --- */}
                {tipoClassifica === 'FIPAV_SYNC' && (
                  <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl space-y-4 text-white shadow-md">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                      <div>
                        <span className="text-xs font-bold text-brand-yellow uppercase tracking-wider block">
                          Sincronizzazione Automatica FIPAV / CRER / CSI
                        </span>
                        <p className="text-xs text-zinc-300 mt-0.5">
                          Incolla il link o il sorgente del girone FIPAV o CSI (es. <code>crer.portalefipav.net</code>, <code>fipavromagna.it</code> o <code>live.centrosportivoitaliano.it</code>).
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setShowHtmlPaste(true)}
                          className="bg-zinc-800 hover:bg-zinc-700 text-brand-yellow font-bold px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-1.5 uppercase tracking-wider border border-zinc-700 cursor-pointer transition-all"
                          title="Incolla il codice sorgente della pagina FIPAV o CSI per importare calendario, classifica, palestre e loghi in 1 secondo"
                        >
                          <Code className="w-3.5 h-3.5 text-brand-yellow" />
                          <span>📋 Incolla Sorgente FIPAV / CSI</span>
                        </button>

                        <button
                          onClick={handleSyncFipav}
                          disabled={isSyncing || !fipavUrl}
                          className="bg-brand-yellow hover:bg-yellow-400 text-black font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 uppercase tracking-wider transition-all disabled:opacity-50 cursor-pointer shadow"
                        >
                          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                          {isSyncing ? 'Scaricamento...' : '⚡ Sincronizza da Link'}
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="url"
                        placeholder="https://crer.portalefipav.net/... oppure https://live.centrosportivoitaliano.it/..."
                        value={fipavUrl}
                        onChange={(e) => setFipavUrl(e.target.value)}
                        className="flex-1 bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 py-2.5 text-xs text-brand-yellow font-mono focus:outline-none focus:border-brand-yellow"
                      />
                    </div>

                    {/* Custom Team Display Name & Club Team Selector Settings */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-zinc-950/70 p-4 border border-zinc-800 rounded-xl">
                      <div className="space-y-1">
                        <label className="text-zinc-400 text-[11px] font-bold uppercase tracking-wider block">
                          Nome Squadra visualizzato nelle Partite
                        </label>
                        <input
                          type="text"
                          value={nomeVisualizzatoGare}
                          onChange={(e) => setNomeVisualizzatoGare(e.target.value)}
                          placeholder="es. Serie D Femminile o SALFEP Volley Academy"
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-brand-yellow"
                        />
                        <p className="text-[10px] text-zinc-500">
                          Sostituisce il generico "NVA" nel calendario delle gare.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label className="text-zinc-400 text-[11px] font-bold uppercase tracking-wider block">
                          Squadra Ufficiale nel Girone FIPAV
                        </label>
                        {classifica.length > 0 ? (
                          <select
                            value={squadraFipavUfficiale}
                            onChange={(e) => handleSelectOfficialTeam(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs font-semibold text-brand-yellow focus:outline-none focus:border-brand-yellow"
                          >
                            <option value="">-- Seleziona quale squadra siamo noi --</option>
                            {classifica.map((r, i) => (
                              <option key={i} value={r.squadra}>
                                {r.pos}. {r.squadra}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={squadraFipavUfficiale}
                            onChange={(e) => setSquadraFipavUfficiale(e.target.value)}
                            placeholder="es. SALFEP VOLLEY ACADEMY FORLI'"
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs font-semibold text-brand-yellow focus:outline-none focus:border-brand-yellow"
                          />
                        )}
                        <p className="text-[10px] text-zinc-500">
                          La riga corrispondente verrà evidenziata in giallo nella classifica.
                        </p>
                      </div>
                    </div>

                    {classifica.length > 0 && !squadraFipavUfficiale.trim() && (
                      <div className="p-3.5 bg-amber-500/15 border border-amber-500/40 rounded-xl flex items-start gap-2.5 text-xs text-amber-200">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="font-bold text-amber-300 uppercase tracking-wide text-[11px]">
                            Attenzione: Squadra Ufficiale non selezionata
                          </p>
                          <p className="text-[11px] text-amber-100/90 leading-relaxed">
                            Il menu "Squadra Ufficiale nel Girone FIPAV" è ancora vuoto: il contrassegno ★ in classifica potrebbe finire sulle righe sbagliate. Seleziona la nostra squadra dal menu qui sopra oppure clicca <b>☆ Seleziona</b> nella tabella qui sotto.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between items-center bg-zinc-950/50 p-3 border border-zinc-800 rounded-xl mt-2">
                      <div className="flex gap-2">
                        <button
                          onClick={handleSaveClassificaConfig}
                          disabled={isSaving}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer transition-all flex items-center gap-1.5"
                          title="Salva impostazioni e link"
                        >
                          <Save className="w-4 h-4" />
                          {isSaving ? 'Salvataggio...' : 'Salva Impostazioni'}
                        </button>
                      </div>

                      {fipavUrl ? (
                        <a
                          href={fipavUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-brand-yellow hover:bg-yellow-400 text-black px-4 py-2 rounded-xl border border-zinc-700 flex items-center gap-2 text-xs font-bold shadow shadow-brand-yellow/20 uppercase tracking-wider animate-pulse-slow"
                          title="Apri pagina FIPAV per copiare il sorgente (Ctrl+U)"
                        >
                          <span>🌐 Apri Pagina FIPAV</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : (
                        <span className="text-zinc-500 text-[10px] italic">Salva un link per abilitare l'apertura rapida.</span>
                      )}
                    </div>

                    {/* QUICK SYNC SOURCE BANNER */}
                    <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <span className="font-bold text-brand-yellow flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                          <Code className="w-4 h-4" />
                          Importazione Rapida via Codice Sorgente FIPAV o CSI (Ctrl+U)
                        </span>
                        <p className="text-zinc-400 text-xs">
                          Incolla direttamente il codice sorgente della pagina FIPAV o CSI per aggiornare sia le gare che la classifica in 1 click (riconosce palestre, orari e loghi ufficiali).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowHtmlPaste(true)}
                        className="bg-brand-yellow hover:bg-yellow-400 text-black font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer transition-all flex items-center gap-1.5 shrink-0"
                      >
                        <Code className="w-4 h-4" />
                        <span>Apri Finestra Incolla Sorgente</span>
                      </button>
                    </div>


                    {/* Synchronized Standings Table Preview */}
                    {classifica.length > 0 && (
                      <div className="mt-4 bg-white text-zinc-900 rounded-xl overflow-hidden border border-zinc-200">
                        <div className="p-3 bg-zinc-100 border-b border-zinc-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs font-bold">
                          <span>Classifica Sincronizzata ({classifica.length} squadre)</span>
                          <span className="text-[11px] text-zinc-500 font-normal">
                            💡 Clicca sul pulsante accanto a una squadra per contrassegnarla come <b>Nostra Squadra</b>.
                          </span>
                        </div>
                        <div className="overflow-x-auto max-h-80">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-zinc-900 text-brand-yellow font-bold text-[10px] uppercase">
                              <tr>
                                <th className="p-2.5 text-center w-10">Pos</th>
                                <th className="p-2.5">Squadra</th>
                                <th className="p-2.5 text-center w-40">Squadra Nostra?</th>
                                <th className="p-2.5 text-center w-16">Punti</th>
                                <th className="p-2.5 text-center w-14">Gare</th>
                                <th className="p-2.5 text-center w-14">Vinte</th>
                                <th className="p-2.5 text-center w-14">Perse</th>
                                <th className="p-2.5 text-center w-14" title="Set Vinti">SV</th>
                                <th className="p-2.5 text-center w-14" title="Set Persi">SP</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 font-mono">
                              {classifica.map((row, idx) => (
                                <tr key={idx} className={row.isMyTeam ? 'bg-amber-100/80 font-bold' : 'hover:bg-zinc-50'}>
                                  <td className="p-2.5 text-center font-bold">{row.pos}</td>
                                  <td className="p-2.5 font-sans font-semibold uppercase">{row.squadra}</td>
                                  <td className="p-2.5 text-center font-sans">
                                    {row.isMyTeam ? (
                                      <span className="bg-amber-500 text-black font-black text-[10px] px-2.5 py-1 rounded-md uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">
                                        ★ {nomeVisualizzatoGare || activeTeam.nome_squadra || 'Nostra'}
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleSelectOfficialTeam(row.squadra)}
                                        className="bg-zinc-100 hover:bg-amber-200 text-zinc-700 hover:text-black border border-zinc-300 text-[10px] font-bold px-2 py-0.5 rounded-md uppercase transition-all cursor-pointer"
                                        title="Imposta come squadra societaria ufficiale"
                                      >
                                        ☆ Seleziona
                                      </button>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-center font-black text-amber-700">{row.punti}</td>
                                  <td className="p-2.5 text-center text-zinc-600">{row.giocate}</td>
                                  <td className="p-2.5 text-center text-emerald-700">{row.vinte}</td>
                                  <td className="p-2.5 text-center text-rose-700">{row.perse}</td>
                                  <td className="p-2.5 text-center text-zinc-700">{row.setVinti ?? '-'}</td>
                                  <td className="p-2.5 text-center text-zinc-500">{row.setPersi ?? '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* --- OPZIONE 2: LINK ESTERNO PANEL --- */}
                {tipoClassifica === 'LINK_ESTERNO' && (
                  <div className="bg-white border border-zinc-200 p-6 rounded-2xl space-y-4 shadow-sm">
                    <div>
                      <h4 className="font-bold text-zinc-950 text-base flex items-center gap-2">
                        <LinkIcon className="w-5 h-5 text-amber-500" />
                        Configura Link Diretto alla Classifica Ufficiale
                      </h4>
                      <p className="text-xs text-zinc-500 mt-1">
                        Incolla il link della pagina del comitato (FIPAV, CSI, UISP). Nella scheda pubblica della squadra comparirà un banner elegante che porterà direttamente alla classifica ufficiale sempre aggiornata.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-zinc-600 text-xs font-semibold uppercase">Nome del Portale / Comitato</label>
                        <input
                          type="text"
                          placeholder="es. FIPAV Romagna - Girone A"
                          value={nomePortaleEsterno}
                          onChange={(e) => setNomePortaleEsterno(e.target.value)}
                          className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-zinc-600 text-xs font-semibold uppercase">URL Pagina Classifica *</label>
                        <input
                          type="url"
                          placeholder="https://www.fipavromagna.it/..."
                          value={linkEsterno}
                          onChange={(e) => setLinkEsterno(e.target.value)}
                          className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                        />
                      </div>
                    </div>

                    {/* Preview of Public Banner */}
                    <div className="p-4 bg-zinc-50 border border-dashed border-zinc-300 rounded-xl space-y-2">
                      <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold">Anteprima Visualizzazione Pubblica:</span>
                      <div className="bg-white border border-zinc-200 p-4 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-sm">
                        <div>
                          <h5 className="font-bold text-zinc-900 text-sm">🏆 Classifica Ufficiale {activeTeam.campionato}</h5>
                          <p className="text-xs text-zinc-500">I risultati e le posizioni del girone sono gestiti su {nomePortaleEsterno || 'portale federale'}.</p>
                        </div>
                        <a
                          href={linkEsterno || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-brand-yellow hover:bg-yellow-400 text-black font-bold px-4 py-2 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow shrink-0"
                        >
                          <span>Consulta Classifica Ufficiale</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        onClick={handleSaveClassificaConfig}
                        disabled={isSaving}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer transition-all flex items-center gap-1.5"
                      >
                        <Save className="w-4 h-4" />
                        {isSaving ? 'Salvataggio...' : 'Salva Impostazioni'}
                      </button>
                    </div>
                  </div>
                )}

                {/* --- OPZIONE 3: DISABILITATA PANEL --- */}
                {tipoClassifica === 'DISABILITATA' && (
                  <div className="bg-zinc-50 border border-zinc-200 p-6 rounded-2xl space-y-4 text-center">
                    <EyeOff className="w-10 h-10 text-zinc-400 mx-auto" />
                    <h4 className="font-bold text-zinc-800 text-base">Classifica Disattivata per questa Squadra</h4>
                    <p className="text-xs text-zinc-500 max-w-md mx-auto">
                      Gli utenti che visitano la scheda pubblica di <b>{activeTeam.nome_squadra}</b> vedranno solo l'Organico Atleti, lo Staff e il Calendario Gare.
                    </p>
                    <button
                      onClick={handleSaveClassificaConfig}
                      disabled={isSaving}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer transition-all inline-flex items-center gap-1.5"
                    >
                      <Save className="w-4 h-4" />
                      {isSaving ? 'Salvataggio...' : 'Conferma e Salva'}
                    </button>
                  </div>
                )}

              </div>
            )}

          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* MATCH CREATE / EDIT MODAL (CON SALVATAGGIO DIRETTO SU FIRESTORE) */}
      {/* ========================================================================= */}
      {editingMatch && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-300 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-zinc-200 pb-3">
              <div>
                <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider font-mono">
                  {activeTeam?.nome_squadra}
                </span>
                <h3 className="text-base font-bold text-zinc-950 flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-amber-500" />
                  {isNewMatch ? 'Aggiungi Nuova Gara' : `Modifica Gara: ${editingMatch.giornata}`}
                </h3>
              </div>
              <button onClick={() => setEditingMatch(null)} className="text-zinc-400 hover:text-zinc-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMatchModal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Giornata / Turno *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. 1ª Giornata"
                    value={editingMatch.giornata}
                    onChange={(e) => setEditingMatch({ ...editingMatch, giornata: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Casa / Trasferta</label>
                  <select
                    value={editingMatch.casa ? 'CASA' : 'TRASFERTA'}
                    onChange={(e) => setEditingMatch({ ...editingMatch, casa: e.target.value === 'CASA' })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                  >
                    <option value="CASA">In Casa (New Volley Academy)</option>
                    <option value="TRASFERTA">In Trasferta</option>
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Squadra Avversaria *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. Volley Cesena"
                    value={editingMatch.avversario}
                    onChange={(e) => setEditingMatch({ ...editingMatch, avversario: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Data Incontro *</label>
                  <input
                    type="text"
                    required
                    placeholder="es. 20/10/2026"
                    value={editingMatch.data}
                    onChange={(e) => setEditingMatch({ ...editingMatch, data: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Orario Inizio</label>
                  <input
                    type="text"
                    placeholder="20:30"
                    value={editingMatch.ora}
                    onChange={(e) => setEditingMatch({ ...editingMatch, ora: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-zinc-600 text-xs font-semibold uppercase">Luogo / Impianto</label>
                  <input
                    type="text"
                    placeholder="es. Palasport Comunale, Forlì"
                    value={editingMatch.luogo || ''}
                    onChange={(e) => setEditingMatch({ ...editingMatch, luogo: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <div className="flex justify-between items-center">
                    <label className="text-zinc-600 text-xs font-semibold uppercase">Link Google Maps (Opzionale)</label>
                    <span className="text-[10px] text-zinc-400">Se vuoto, la mappa viene cercata in automatico</span>
                  </div>
                  <input
                    type="text"
                    placeholder="https://maps.app.goo.gl/... o vuoto"
                    value={editingMatch.link_mappa || ''}
                    onChange={(e) => setEditingMatch({ ...editingMatch, link_mappa: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-2.5 text-xs font-medium text-zinc-900"
                  />
                </div>

                {/* Score & Sets */}
                <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl sm:col-span-2 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-zinc-900 uppercase">Risultato Finale & Punteggio</span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-emerald-800">
                      <input
                        type="checkbox"
                        checked={editingMatch.terminata}
                        onChange={(e) => setEditingMatch({ ...editingMatch, terminata: e.target.checked })}
                        className="rounded text-emerald-600"
                      />
                      Gara Conclusa (Disputata)
                    </label>
                  </div>

                  {editingMatch.terminata && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <label className="text-zinc-500 text-[10px] font-bold uppercase">Set Vinti NVA</label>
                        <input
                          type="number"
                          min="0"
                          max="3"
                          value={editingMatch.setNva ?? 3}
                          onChange={(e) => {
                            const v = parseInt(e.target.value, 10);
                            const opp = editingMatch.setAvversario ?? 0;
                            setEditingMatch({
                              ...editingMatch,
                              setNva: v,
                              risultato: editingMatch.casa ? `${v} - ${opp}` : `${opp} - ${v}`
                            });
                          }}
                          className="w-full bg-white border border-zinc-300 rounded-xl p-2 text-xs font-bold text-center"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-zinc-500 text-[10px] font-bold uppercase">Set Avversario</label>
                        <input
                          type="number"
                          min="0"
                          max="3"
                          value={editingMatch.setAvversario ?? 0}
                          onChange={(e) => {
                            const v = parseInt(e.target.value, 10);
                            const nva = editingMatch.setNva ?? 3;
                            setEditingMatch({
                              ...editingMatch,
                              setAvversario: v,
                              risultato: editingMatch.casa ? `${nva} - ${v}` : `${v} - ${nva}`
                            });
                          }}
                          className="w-full bg-white border border-zinc-300 rounded-xl p-2 text-xs font-bold text-center"
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-zinc-500 text-[10px] font-bold uppercase">Parziali Set</label>
                        <input
                          type="text"
                          placeholder="es. 25-22, 23-25, 25-19, 25-18"
                          value={editingMatch.parzialiSet || ''}
                          onChange={(e) => setEditingMatch({ ...editingMatch, parzialiSet: e.target.value })}
                          className="w-full bg-white border border-zinc-300 rounded-xl p-2 text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setEditingMatch(null)}
                  className="bg-zinc-200 hover:bg-zinc-300 text-zinc-700 font-medium px-4 py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="bg-brand-yellow hover:bg-yellow-400 text-black font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer transition-all"
                >
                  Salva e Pubblica Gara
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
 
      {/* ========================================================================= */}
      {/* MODAL INCOLLA SORGENTE FIPAV / CRER (ACCESSIBILE DA TUTTE LE SCHEDE) */}
      {/* ========================================================================= */}
      {showHtmlPaste && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-950 border border-brand-yellow/40 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-white">
            <div className="flex justify-between items-start border-b border-zinc-800 pb-3">
              <div>
                <span className="text-[10px] font-bold text-brand-yellow uppercase tracking-wider font-mono">
                  {activeTeam?.nome_squadra} • Sincronizzazione Campionato
                </span>
                <h3 className="text-base font-bold text-white flex items-center gap-2 mt-0.5">
                  <Code className="w-5 h-5 text-brand-yellow" />
                  {pendingPreview
                    ? `Anteprima Modifiche (${getModeLabel(pendingPreview.mode)})`
                    : 'Sincronizzazione da Sorgente FIPAV o CSI'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closePasteModal}
                className="text-zinc-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {pendingPreview ? (
              <div data-testid="fipav-preview-panel" className="space-y-4">
                <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-300">
                    Sorgente: <b className="text-brand-yellow">{pendingPreview.sourceLabel}</b>
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {pendingPreview.nextClassifica.length} squadre • {pendingPreview.nextPartite.length} gare totali
                  </span>
                </div>

                {/* Avvisi Anomalie / Sicurezza */}
                {pendingPreview.diff.warnings.length > 0 && (
                  <div className="p-3.5 bg-amber-500/15 border border-amber-500/40 rounded-xl space-y-1.5 text-xs text-amber-200">
                    <div className="flex items-center gap-1.5 font-bold text-amber-300 uppercase text-[11px]">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Controlla prima di confermare</span>
                    </div>
                    <ul className="space-y-1 text-[11px] list-disc list-inside">
                      {pendingPreview.diff.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Diff o Nessuna Modifica */}
                {!pendingPreview.diff.hasChanges ? (
                  <div className="p-5 bg-zinc-900/80 border border-zinc-700 rounded-xl text-center space-y-1.5">
                    <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
                    <p className="text-sm font-bold text-white">
                      Nessuna modifica rilevata
                    </p>
                    <p className="text-xs text-zinc-400">
                      Il sito è già allineato ai dati della sorgente FIPAV/CSI selezionata.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingPreview.diff.matchChanges.length > 0 && (
                      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-brand-yellow flex items-center gap-1.5">
                          <Calendar className="w-4 h-4" />
                          <span>Variazioni Gare ({pendingPreview.diff.matchChanges.length})</span>
                        </p>
                        <ul className="space-y-1.5 max-h-44 overflow-y-auto text-xs font-mono">
                          {pendingPreview.diff.matchChanges.map((mc, i) => (
                            <li key={i} className="flex items-start gap-2 text-zinc-200 bg-black/30 px-2.5 py-1.5 rounded-lg">
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 mt-0.5 ${
                                mc.kind === 'result'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : mc.kind === 'added'
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : 'bg-amber-500/20 text-amber-300'
                              }`}>
                                {mc.kind === 'result' ? 'RISULTATO' : mc.kind === 'added' ? 'NUOVA' : 'ORARIO/DATA'}
                              </span>
                              <span>{mc.summary}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {pendingPreview.diff.standingsChanges.length > 0 && (
                      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                          <Trophy className="w-4 h-4" />
                          <span>Variazioni Classifica ({pendingPreview.diff.standingsChanges.length})</span>
                        </p>
                        <ul className="space-y-1.5 max-h-44 overflow-y-auto text-xs font-mono">
                          {pendingPreview.diff.standingsChanges.map((sc, i) => (
                            <li
                              key={i}
                              className={`flex items-start gap-2 px-2.5 py-1.5 rounded-lg ${
                                sc.isMyTeam
                                  ? 'bg-amber-500/15 text-amber-200 border border-amber-500/30 font-bold'
                                  : 'bg-black/30 text-zinc-200'
                              }`}
                            >
                              {sc.isMyTeam && <span className="text-brand-yellow shrink-0">★</span>}
                              <span>{sc.summary}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="p-2.5 bg-zinc-900/60 border border-zinc-800 rounded-xl text-[11px] text-zinc-400 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span><b>Protezione Intelligente attiva:</b> i risultati già presenti su gare scoperte e i link Google Maps restano protetti.</span>
                </div>

                {/* Pulsanti Conferma Anteprima */}
                <div className="pt-3 border-t border-zinc-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  <button
                    type="button"
                    data-testid="fipav-preview-back"
                    disabled={isImportingHtml}
                    onClick={() => setPendingPreview(null)}
                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-200 font-bold text-xs uppercase cursor-pointer"
                  >
                    ← Modifica Sorgente
                  </button>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    {!pendingPreview.diff.hasChanges && (
                      <button
                        type="button"
                        disabled={isImportingHtml}
                        onClick={closePasteModal}
                        className="px-4 py-2.5 rounded-xl bg-zinc-700 hover:bg-zinc-600 text-white font-bold text-xs uppercase cursor-pointer"
                      >
                        Chiudi (nessuna modifica)
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="fipav-preview-confirm"
                      disabled={isImportingHtml}
                      onClick={handleConfirmSyncPreview}
                      className={`font-bold px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow-lg cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-50 ${
                        pendingPreview.diff.hasChanges
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/30'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700'
                      }`}
                    >
                      {isImportingHtml ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      <span>
                        {isImportingHtml
                          ? 'Salvataggio...'
                          : pendingPreview.diff.hasChanges
                            ? 'Conferma e Applica'
                            : 'Salva comunque'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
            <>
            <div className="space-y-3">
              <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-3.5 space-y-2 text-xs">
                <p className="text-zinc-200 font-semibold">
                  Come aggiornare:
                </p>
                <ol className="list-decimal list-inside space-y-1 text-zinc-300">
                  <li>
                    Apri o scarica la pagina del campionato su FIPAV o CSI{' '}
                    {fipavUrl && (
                      <a
                        href={fipavUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-brand-yellow hover:underline ml-1 font-semibold"
                      >
                        (Apri Link <ExternalLink className="w-3 h-3" />)
                      </a>
                    )}
                  </li>
                  <li>Usa <b>Carica file sorgente (.html/.txt)</b> qui sotto (consigliato per evitare tagli) oppure copia-incolla via <b>Ctrl + U</b> → <b>Ctrl + A</b> → <b>Ctrl + C</b></li>
                </ol>
              </div>

              {/* Upload diretto file .html / .htm / .txt (con drag & drop) */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOverSource(true);
                }}
                onDragLeave={() => setIsDragOverSource(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOverSource(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleLoadSourceFile(file);
                }}
                className={`rounded-xl border border-dashed p-3 transition-colors ${
                  isDragOverSource
                    ? 'border-brand-yellow bg-brand-yellow/10'
                    : 'border-zinc-700 bg-zinc-900/60 hover:border-brand-yellow/60'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-brand-yellow shrink-0" />
                      <span>Carica file sorgente da PC (.html / .txt)</span>
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                      {uploadedFileName
                        ? `✓ Caricato: ${uploadedFileName} (${pastedHtml.length.toLocaleString('it-IT')} caratteri)`
                        : 'Trascina qui la pagina HTML salvata oppure seleziona il file per riempire il campo in modo integro.'}
                    </p>
                  </div>
                  <label className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider shrink-0 transition-colors cursor-pointer ${
                    isReadingFile
                      ? 'bg-zinc-800 text-amber-300 cursor-wait'
                      : 'bg-brand-yellow hover:bg-yellow-400 text-black shadow'
                  }`}>
                    {isReadingFile ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Lettura...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>Carica file sorgente</span>
                      </>
                    )}
                    <input
                      type="file"
                      data-testid="fipav-file-input"
                      accept=".html,.htm,.txt,text/html,text/plain"
                      disabled={isReadingFile}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) handleLoadSourceFile(file);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-bold text-zinc-300 uppercase tracking-wider text-[11px]">
                    Codice Sorgente HTML o Testo della Pagina:
                  </label>
                  <div className="flex items-center gap-2">
                    {pastedHtml && (
                      <>
                        <span className="text-emerald-400 font-mono text-[11px]">
                          ✓ {pastedHtml.length.toLocaleString('it-IT')} caratteri
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPastedHtml('');
                            setUploadedFileName(null);
                          }}
                          className="text-[10px] font-mono text-zinc-400 hover:text-red-300 underline cursor-pointer"
                        >
                          Svuota
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <textarea
                  rows={7}
                  value={pastedHtml}
                  onChange={(e) => {
                    setPastedHtml(e.target.value);
                    if (uploadedFileName) setUploadedFileName(null);
                  }}
                  placeholder="Incolla qui il codice sorgente oppure carica un file .html/.txt qui sopra..."
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl p-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-brand-yellow"
                />
              </div>

              <div className="p-3 bg-zinc-900/60 border border-zinc-800 rounded-xl text-[11px] text-zinc-400 space-y-1">
                <p className="flex items-center gap-1.5 text-zinc-300 font-medium">
                  <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span><b>Protezione Intelligente:</b> I risultati manuali, le partite già giocate e i link Google Maps inseriti vengono preservati automaticamente.</span>
                </p>
              </div>
            </div>

            {/* Pulsanti Azione */}
            <div className="pt-3 border-t border-zinc-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <button
                type="button"
                disabled={isImportingHtml}
                onClick={closePasteModal}
                className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white disabled:opacity-50 transition-colors cursor-pointer text-center"
              >
                Annulla
              </button>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleImportPastedHtml('ONLY_GARE')}
                  disabled={!pastedHtml.trim() || isImportingHtml}
                  className="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 hover:text-amber-200 border border-amber-500/40 font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer transition-all flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Aggiorna esclusivamente il calendario gare senza toccare o sostituire la classifica o la modalità link esterno"
                >
                  <Calendar className="w-4 h-4 text-amber-400" />
                  <span>Importa Solo Gare</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleImportPastedHtml('ONLY_CLASSIFICA')}
                  disabled={!pastedHtml.trim() || isImportingHtml}
                  className="bg-zinc-800 hover:bg-zinc-700 text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer transition-all flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Aggiorna esclusivamente la tabella classifica senza toccare le gare esistenti"
                >
                  <Trophy className="w-4 h-4 text-emerald-400" />
                  <span>Aggiorna Solo Classifica</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleImportPastedHtml('ALL')}
                  disabled={!pastedHtml.trim() || isImportingHtml}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-emerald-900/30 cursor-pointer transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Anteprima delle modifiche e aggiornamento calendario gare e classifica"
                >
                  {isImportingHtml ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>{isImportingHtml ? 'Sincronizzazione...' : 'Aggiorna Tutto'}</span>
                </button>
              </div>
            </div>
            </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
