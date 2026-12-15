import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import jsPDF from 'jspdf';
import { PiscinasService } from '../../services/piscinas.service';
import { UsuariosService } from '../../services/usuarios.service';
import { AuthService } from '../../services/auth.service';
import { AJUSTES_POR_DEFECTO, AjustesService } from '../../services/ajustes.service';
import { PresupuestosService } from '../../services/presupuestos.service';
import { InformesService } from '../../services/informes.service';
import { InformePdfService } from '../../services/informe-pdf.service';
import { PresupuestoPdfService } from '../../services/presupuesto-pdf.service';
import { TareasService } from '../../services/tareas.service';
import { ETIQUETA_FORMA_PAGO, Piscina } from '../../models/piscina';
import { Usuario } from '../../models/usuario';
import { Presupuesto } from '../../models/presupuesto';
import { Informe } from '../../models/informe';
import { Tarea } from '../../models/tarea';
import { aFecha, compararFechas, fechaRelativa, formatearFecha } from '../../utils/fechas';
import {
  ETIQUETA_TESELA,
  RANGO_CLORO,
  RANGO_PH,
  estadoTesela,
  formatearEuros,
  formatearNumero,
} from '../../utils/piscina-estado';
import {
  diasParaLimpieza,
  etiquetaFrecuencia,
  limpiezaVencida,
  temporadaActual,
} from '../../utils/temporada';
import { IconComponent } from '../../shared/ui/icon.component';
import { ModalComponent } from '../../shared/ui/modal.component';
import { PageHeaderComponent } from '../../shared/ui/page-header.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state.component';
import { GaugeComponent } from '../../shared/ui/gauge.component';
import { ToastService } from '../../shared/ui/toast.service';
import { ConfirmService } from '../../shared/ui/confirm.service';
import { FormularioPiscinaComponent } from '../formulario-piscina/formulario-piscina.component';
import { ComponentesPiscinaComponent } from '../componentes-piscina/componentes-piscina.component';
import { CLASE_ESTADO_TAREA, CLASE_PRIORIDAD, ETIQUETA_ESTADO_TAREA } from '../home/home.component';
import { Limpieza } from '../../models/limpieza';
import { LimpiezasService } from '../../services/limpiezas.service';

type Pestana = 'resumen' | 'componentes' | 'tareas' | 'limpiezas' | 'presupuestos' | 'informe' | 'equipo';

const PESTANAS: Pestana[] = ['resumen', 'componentes', 'tareas', 'limpiezas', 'presupuestos', 'informe', 'equipo'];

/** Limpiezas que se cargan de cada vez en el historial. */
const LIMPIEZAS_POR_PAGINA = 20;

@Component({
  selector: 'app-piscina-detalle',
  standalone: true,
  imports: [
    RouterLink,
    FormsModule,
    IconComponent,
    ModalComponent,
    PageHeaderComponent,
    EmptyStateComponent,
    GaugeComponent,
    FormularioPiscinaComponent,
    ComponentesPiscinaComponent,
  ],
  templateUrl: './piscina-detalle.component.html',
  styleUrls: ['./piscina-detalle.component.css'],
})
export class PiscinaDetalleComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private piscinasService = inject(PiscinasService);
  private usuariosService = inject(UsuariosService);
  private authService = inject(AuthService);
  private ajustesService = inject(AjustesService);
  private presupuestosService = inject(PresupuestosService);
  private informesService = inject(InformesService);
  private informePdf = inject(InformePdfService);
  private presupuestoPdf = inject(PresupuestoPdfService);
  private tareasService = inject(TareasService);
  private limpiezasService = inject(LimpiezasService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly RANGO_PH = RANGO_PH;
  readonly RANGO_CLORO = RANGO_CLORO;
  readonly ETIQUETA_TESELA = ETIQUETA_TESELA;
  readonly ETIQUETA_ESTADO_TAREA = ETIQUETA_ESTADO_TAREA;
  readonly CLASE_ESTADO_TAREA = CLASE_ESTADO_TAREA;
  readonly CLASE_PRIORIDAD = CLASE_PRIORIDAD;
  readonly formatearFecha = formatearFecha;
  readonly fechaRelativa = fechaRelativa;
  readonly formatearNumero = formatearNumero;
  readonly formatearEuros = formatearEuros;
  readonly etiquetaFrecuencia = etiquetaFrecuencia;

  usuarioActual = signal<Usuario | null>(null);
  piscinaId: string | null = null;
  piscina = signal<Piscina | null>(null);
  cargando = signal(true);
  error = signal<string | null>(null);

  protected readonly ETIQUETA_FORMA_PAGO = ETIQUETA_FORMA_PAGO;

  pestana = signal<Pestana>('resumen');
  modalEdicion = signal(false);
  modalQR = signal(false);
  qrUrl = signal('');

  verano = signal(AJUSTES_POR_DEFECTO.temporadaVerano);
  ivaGlobal = signal(AJUSTES_POR_DEFECTO.iva);

  presupuestos = signal<Presupuesto[]>([]);
  cargandoPresupuestos = signal(false);
  presupuestoSeleccionado = signal<Presupuesto | null>(null);

  informe = signal<Informe | null>(null);
  cargandoInforme = signal(false);
  generandoInforme = signal(false);

  tareas = signal<Tarea[]>([]);
  cargandoTareas = signal(false);

  limpiezas = signal<Limpieza[]>([]);
  cargandoLimpiezas = signal(false);
  /** null hasta la primera carga: el historial se pide al abrir la pestaña. */
  limiteLimpiezas = signal<number | null>(null);
  hayMasLimpiezas = signal(false);

  tecnicos = signal<Usuario[]>([]);
  tecnicoSeleccionado = signal('');
  asignandoTecnico = signal(false);

  // ---------- Permisos ----------

  rol = computed(() => this.usuarioActual()?.rol ?? 'invitado');
  /** Administrador o gestor (el gestor puede lo mismo salvo usuarios y ajustes). */
  esAdmin = computed(() => this.rol() === 'administrador' || this.rol() === 'gestor');
  esCliente = computed(() => this.rol() === 'cliente');
  esInterno = computed(() => this.esAdmin() || this.rol() === 'tecnico');
  /** Admin y técnicos gestionan componentes; el cliente solo los ve. */
  puedeGestionarComponentes = computed(() => this.esInterno());

  /** Compatibilidad con plantillas antiguas. */
  puedeEditar(): boolean {
    return this.esAdmin();
  }

  pestanasVisibles = computed(() => {
    const rol = this.rol();
    const visibles: { id: Pestana; etiqueta: string; contador?: number }[] = [
      { id: 'resumen', etiqueta: 'Resumen' },
      { id: 'componentes', etiqueta: 'Componentes' },
    ];
    if (rol === 'administrador' || rol === 'gestor' || rol === 'tecnico') {
      visibles.push({ id: 'tareas', etiqueta: 'Tareas', contador: this.tareasAbiertas().length || undefined });
    }
    visibles.push({ id: 'limpiezas', etiqueta: 'Limpiezas' });
    if (rol !== 'tecnico') {
      visibles.push({ id: 'presupuestos', etiqueta: 'Presupuestos', contador: this.presupuestos().length || undefined });
    }
    visibles.push({ id: 'informe', etiqueta: 'Informe' });
    visibles.push({ id: 'equipo', etiqueta: 'Técnico' });
    return visibles;
  });

  // ---------- Estado de la piscina ----------

  temporada = computed(() => temporadaActual(this.verano()));

  estado = computed(() => {
    const p = this.piscina();
    return p ? estadoTesela(p, limpiezaVencida(p, this.verano())) : 'off';
  });

  diasLimpieza = computed(() => {
    const p = this.piscina();
    return p ? diasParaLimpieza(p, this.verano()) : null;
  });

  textoProximaLimpieza = computed(() => {
    const p = this.piscina();
    const d = this.diasLimpieza();
    if (!p || p.estado === 'cerrada') return 'Piscina cerrada';
    if (d === null) return 'Sin frecuencia definida';
    if (d < 0) return `Atrasada ${-d} ${-d === 1 ? 'día' : 'días'}`;
    if (d === 0) return 'Toca hoy';
    if (d === 1) return 'Toca mañana';
    return `Toca en ${d} días`;
  });

  tareasAbiertas = computed(() => this.tareas().filter(t => t.estado === 'pendiente' || t.estado === 'en progreso'));
  tareasCerradas = computed(() => this.tareas().filter(t => t.estado === 'completada' || t.estado === 'facturado'));

  tecnicosAsignados = computed(() => {
    const ids = this.piscina()?.tecnicosAsignados ?? [];
    return this.tecnicos().filter(t => ids.includes(t.uid));
  });

  tecnicosDisponibles = computed(() => {
    const ids = this.piscina()?.tecnicosAsignados ?? [];
    return this.tecnicos().filter(t => !ids.includes(t.uid));
  });

  resumenInforme = computed(() => {
    const lineas = this.informe()?.lineas ?? [];
    return {
      bien: lineas.filter(l => l.estado === 'bien').length,
      regular: lineas.filter(l => l.estado === 'regular').length,
      mal: lineas.filter(l => l.estado === 'mal').length,
    };
  });

  ngOnInit(): void {
    this.usuarioActual.set(this.authService.obtenerUsuarioActual());
    this.ajustesService.obtenerAjustes().subscribe(a => {
      this.verano.set(a.temporadaVerano);
      this.ivaGlobal.set(a.iva);
    });

    const tab = this.route.snapshot.queryParamMap.get('tab') as Pestana | null;
    if (tab && PESTANAS.includes(tab)) this.pestana.set(tab);
    if (this.pestana() === 'limpiezas') this.limiteLimpiezas.set(LIMPIEZAS_POR_PAGINA);

    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.piscinaId = id;
    this.generarQR(id);
    this.cargarPiscina(id);
    this.cargarInforme(id);
    if (this.rol() !== 'tecnico') this.cargarPresupuestos(id);
    if (this.esInterno()) this.cargarTareas(id);
    if (this.limiteLimpiezas() !== null) this.cargarLimpiezas(id);
    this.cargarTecnicos();
  }

  cambiarPestana(p: Pestana): void {
    this.pestana.set(p);
    if (p === 'limpiezas' && this.limiteLimpiezas() === null && this.piscinaId) {
      this.limiteLimpiezas.set(LIMPIEZAS_POR_PAGINA);
      this.cargarLimpiezas(this.piscinaId);
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: p === 'resumen' ? null : p },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  // ---------- Carga ----------

  cargarPiscina(id: string): void {
    this.cargando.set(true);
    this.error.set(null);
    this.piscinasService.obtenerPiscinaPorId(id).subscribe({
      next: (p: any) => {
        this.piscina.set({
          ...p,
          fechaCreacion: aFecha(p.fechaCreacion) ?? new Date(),
          ultimaLimpieza: aFecha(p.ultimaLimpieza) ?? null,
          horasFiltracion: p.horasFiltracion ?? 0,
          tipo: p.tipo ?? 'comunidad',
          estado: p.estado ?? 'abierta',
        });
        this.cargando.set(false);
      },
      error: () => {
        this.error.set('No se ha encontrado la piscina o no se pudo cargar.');
        this.cargando.set(false);
      },
    });
  }

  cargarTecnicos(): void {
    this.usuariosService.obtenerTecnicos().subscribe({
      next: tecnicos => this.tecnicos.set(tecnicos),
      error: () => {},
    });
  }

  cargarPresupuestos(id: string): void {
    this.cargandoPresupuestos.set(true);
    this.presupuestosService.obtenerPresupuestosPorPiscina(id).subscribe({
      next: lista => {
        this.presupuestos.set(lista.sort((a, b) => compararFechas(b.fechaCreacion, a.fechaCreacion)));
        this.cargandoPresupuestos.set(false);
      },
      error: () => {
        this.cargandoPresupuestos.set(false);
        this.toast.error('No se pudieron cargar los presupuestos');
      },
    });
  }

  async descargarInforme(): Promise<void> {
    const inf = this.informe();
    const p = this.piscina();
    if (!inf || !p) return;
    this.generandoInforme.set(true);
    try {
      await this.informePdf.descargar(inf, { nombre: p.nombre, ubicacion: p.ubicacion });
    } catch {
      this.toast.error('No se pudo generar el PDF');
    } finally {
      this.generandoInforme.set(false);
    }
  }

  cargarInforme(id: string): void {
    this.cargandoInforme.set(true);
    this.informesService.obtenerInformePorPiscina(id).subscribe({
      next: informe => {
        this.informe.set(informe);
        this.cargandoInforme.set(false);
      },
      error: () => {
        this.cargandoInforme.set(false);
        this.toast.error('No se pudo cargar el informe');
      },
    });
  }

  cargarTareas(id: string): void {
    this.cargandoTareas.set(true);
    this.tareasService.obtenerTareasPorPiscina(id).subscribe({
      next: tareas => {
        this.tareas.set(tareas.sort((a, b) => compararFechas(b.fechaCreacion, a.fechaCreacion)));
        this.cargandoTareas.set(false);
      },
      error: () => {
        this.cargandoTareas.set(false);
        this.toast.error('No se pudieron cargar las tareas');
      },
    });
  }

  cargarLimpiezas(id: string): void {
    const limite = this.limiteLimpiezas() ?? LIMPIEZAS_POR_PAGINA;
    this.cargandoLimpiezas.set(true);
    // Se pide una de más para saber si queda historial por enseñar.
    this.limpiezasService.obtenerUltimas(id, limite + 1).subscribe({
      next: lista => {
        this.limpiezas.set(lista.slice(0, limite));
        this.hayMasLimpiezas.set(lista.length > limite);
        this.cargandoLimpiezas.set(false);
      },
      error: () => {
        this.cargandoLimpiezas.set(false);
        this.toast.error('No se pudo cargar el historial de limpiezas');
      },
    });
  }

  verMasLimpiezas(): void {
    if (!this.piscinaId) return;
    this.limiteLimpiezas.update(n => (n ?? 0) + LIMPIEZAS_POR_PAGINA);
    this.cargarLimpiezas(this.piscinaId);
  }

  /** «lunes, 14 dic 2026 · 09:00» */
  fechaHoraLimpieza(iso: string): string {
    const d = aFecha(iso);
    if (!d) return '—';
    const fecha = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
    const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return `${fecha} · ${hora}`;
  }

  // ---------- Edición ----------

  alGuardarEdicion(cambios: Partial<Piscina>): void {
    const actual = this.piscina();
    if (actual) {
      this.piscina.set({
        ...actual,
        ...cambios,
        ultimaLimpieza: cambios.ultimaLimpieza ?? actual.ultimaLimpieza,
      } as Piscina);
    }
    this.modalEdicion.set(false);
    this.toast.ok('Cambios guardados');
  }

  async cambiarEstado(): Promise<void> {
    const p = this.piscina();
    if (!p?.id || !this.esAdmin()) return;
    const nuevo: Piscina['estado'] = p.estado === 'abierta' ? 'cerrada' : 'abierta';
    const ok = await this.confirm.confirmar({
      titulo: nuevo === 'cerrada' ? '¿Marcar la piscina como cerrada?' : '¿Volver a abrir la piscina?',
      mensaje:
        nuevo === 'cerrada'
          ? 'Dejará de generar avisos de limpieza y aparecerá en gris en el mosaico.'
          : 'Volverá a contar para los avisos de limpieza y parámetros.',
      confirmar: nuevo === 'cerrada' ? 'Cerrar piscina' : 'Abrir piscina',
    });
    if (!ok) return;
    try {
      await this.piscinasService.actualizarPiscina(p.id, { estado: nuevo });
      this.piscina.set({ ...p, estado: nuevo });
      this.toast.ok(nuevo === 'cerrada' ? 'Piscina cerrada' : 'Piscina abierta');
    } catch {
      this.toast.error('No se pudo cambiar el estado');
    }
  }

  // ---------- Técnico ----------

  async asignarTecnico(): Promise<void> {
    const uid = this.tecnicoSeleccionado();
    if (!this.piscinaId || !uid) return;
    this.asignandoTecnico.set(true);
    try {
      await this.piscinasService.asignarTecnico(this.piscinaId, uid);
      const p = this.piscina();
      if (p) this.piscina.set({ ...p, tecnicosAsignados: [uid] });
      this.tecnicoSeleccionado.set('');
      this.toast.ok('Técnico asignado');
    } catch {
      this.toast.error('No se pudo asignar el técnico');
    } finally {
      this.asignandoTecnico.set(false);
    }
  }

  async desasignarTecnico(t: Usuario): Promise<void> {
    if (!this.piscinaId) return;
    const ok = await this.confirm.confirmar({
      titulo: `¿Quitar a ${t.nombre} de esta piscina?`,
      mensaje: 'Dejará de verla en su lista de trabajo.',
      confirmar: 'Quitar',
      peligro: true,
    });
    if (!ok) return;
    this.asignandoTecnico.set(true);
    try {
      await this.piscinasService.desasignarTecnico(this.piscinaId, t.uid);
      const p = this.piscina();
      if (p) this.piscina.set({ ...p, tecnicosAsignados: (p.tecnicosAsignados ?? []).filter(u => u !== t.uid) });
      this.toast.ok('Técnico quitado');
    } catch {
      this.toast.error('No se pudo quitar el técnico');
    } finally {
      this.asignandoTecnico.set(false);
    }
  }

  iniciales(nombre: string): string {
    return nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(p => p[0]!.toUpperCase())
      .join('');
  }

  // ---------- Presupuestos ----------

  baseImponible(p: Presupuesto): number {
    return (p.lineas ?? []).reduce((acc, l) => acc + (Number(l.total) || 0), 0);
  }

  ivaDe(p: Presupuesto): number {
    return p.iva ?? this.ivaGlobal();
  }

  totalConIva(p: Presupuesto): number {
    return this.baseImponible(p) * (1 + this.ivaDe(p) / 100);
  }

  async aceptarPresupuesto(p: Presupuesto): Promise<void> {
    if (!this.esCliente() || p.estado !== 'pendiente' || !p.id) return;
    const ok = await this.confirm.confirmar({
      titulo: '¿Aceptar este presupuesto?',
      mensaje: `${p.descripcion} · ${formatearEuros(this.totalConIva(p))} IVA incluido`,
      confirmar: 'Aceptar presupuesto',
    });
    if (!ok) return;
    try {
      const tareaId = await this.presupuestosService.actualizarPresupuesto(p.id, { estado: 'aceptado' });
      this.presupuestos.update(lista => lista.map(x => (x.id === p.id ? { ...x, estado: 'aceptado' as const } : x)));
      if (tareaId) this.cargarTareas(p.piscinaId);
      if (this.presupuestoSeleccionado()?.id === p.id) {
        this.presupuestoSeleccionado.set({ ...p, estado: 'aceptado' });
      }
      this.toast.ok('Presupuesto aceptado', 'Nos pondremos en contacto para programar el trabajo.');
    } catch {
      this.toast.error('No se pudo aceptar el presupuesto');
    }
  }

  async generarPDFPresupuesto(presupuesto: Presupuesto): Promise<void> {
    const p = this.piscina();
    try {
      await this.presupuestoPdf.descargarPresupuesto(
        presupuesto,
        p ? { nombre: p.nombre, ubicacion: p.ubicacion } : null,
        this.ivaGlobal(),
      );
    } catch {
      this.toast.error('No se pudo generar el PDF');
    }
  }

  // ---------- QR ----------

  generarQR(id: string): void {
    const url = `${window.location.origin}/publica/piscinas/${id}`;
    this.qrUrl.set(`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(url)}`);
  }

  descargarQRPDF(): void {
    const piscina = this.piscina();
    const qr = this.qrUrl();
    if (!piscina || !qr) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      const doc = new jsPDF();
      const ancho = doc.internal.pageSize.getWidth();
      const lado = 100;
      doc.addImage(img, 'PNG', (ancho - lado) / 2, 40, lado, lado);
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text(piscina.nombre, ancho / 2, 155, { align: 'center' });
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text('Escanea para ver el estado del agua', ancho / 2, 163, { align: 'center' });
      doc.save(`QR_${piscina.nombre.replace(/\s+/g, '_')}.pdf`);
    };
    img.onerror = () => this.toast.error('No se pudo generar el PDF del QR');
    img.src = qr;
  }
}
