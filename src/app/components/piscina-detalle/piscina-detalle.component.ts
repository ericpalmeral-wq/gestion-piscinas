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
import { TareasService } from '../../services/tareas.service';
import { Piscina } from '../../models/piscina';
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

type Pestana = 'resumen' | 'componentes' | 'tareas' | 'presupuestos' | 'informe' | 'equipo';

const PESTANAS: Pestana[] = ['resumen', 'componentes', 'tareas', 'presupuestos', 'informe', 'equipo'];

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
  private tareasService = inject(TareasService);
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

  tecnicos = signal<Usuario[]>([]);
  tecnicoSeleccionado = signal('');
  asignandoTecnico = signal(false);

  // ---------- Permisos ----------

  rol = computed(() => this.usuarioActual()?.rol ?? 'invitado');
  esAdmin = computed(() => this.rol() === 'administrador');
  esCliente = computed(() => this.rol() === 'cliente');
  esInterno = computed(() => this.rol() === 'administrador' || this.rol() === 'tecnico');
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
    if (rol === 'administrador' || rol === 'tecnico') {
      visibles.push({ id: 'tareas', etiqueta: 'Tareas', contador: this.tareasAbiertas().length || undefined });
    }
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

    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.piscinaId = id;
    this.generarQR(id);
    this.cargarPiscina(id);
    this.cargarInforme(id);
    if (this.rol() !== 'tecnico') this.cargarPresupuestos(id);
    if (this.esInterno()) this.cargarTareas(id);
    this.cargarTecnicos();
  }

  cambiarPestana(p: Pestana): void {
    this.pestana.set(p);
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
          nivelCloro: p.nivelCloro ?? 0,
          pHAgua: p.pHAgua ?? 0,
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
    this.usuariosService.obtenerUsuarios().subscribe({
      next: usuarios => this.tecnicos.set(usuarios.filter(u => u.rol === 'tecnico')),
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
      await this.presupuestosService.actualizarPresupuesto(p.id, { estado: 'aceptado' });
      this.presupuestos.update(lista => lista.map(x => (x.id === p.id ? { ...x, estado: 'aceptado' as const } : x)));
      if (this.presupuestoSeleccionado()?.id === p.id) {
        this.presupuestoSeleccionado.set({ ...p, estado: 'aceptado' });
      }
      this.toast.ok('Presupuesto aceptado', 'Nos pondremos en contacto para programar el trabajo.');
    } catch {
      this.toast.error('No se pudo aceptar el presupuesto');
    }
  }

  async generarPDFPresupuesto(presupuesto: Presupuesto): Promise<void> {
    const doc = new jsPDF();
    const ancho = doc.internal.pageSize.getWidth();
    const marca: [number, number, number] = [14, 110, 120];
    let y = 15;

    try {
      const logo = await this.cargarImagenBase64('assets/images/logo-ejl.png');
      doc.addImage(logo, 'PNG', (ancho - 80) / 2, 6, 80, 40);
    } catch {
      /* sin logo */
    }

    y = 56;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(11, 31, 36);
    doc.text('Presupuesto', 20, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(80, 96, 100);
    doc.text(`${this.piscina()?.nombre ?? ''} · ${formatearFecha(presupuesto.fechaCreacion)}`, 20, y + 6);
    y += 16;

    doc.setFontSize(11);
    doc.setTextColor(11, 31, 36);
    const desc = doc.splitTextToSize(presupuesto.descripcion || '', 170);
    doc.text(desc, 20, y);
    y += desc.length * 5 + 8;

    doc.setFillColor(...marca);
    doc.rect(20, y - 5, 170, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('Descripción', 24, y);
    doc.text('Cant.', 120, y, { align: 'right' });
    doc.text('Precio', 152, y, { align: 'right' });
    doc.text('Total', 186, y, { align: 'right' });
    y += 9;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(11, 31, 36);
    for (const l of presupuesto.lineas ?? []) {
      const lineas = doc.splitTextToSize(String(l.descripcion ?? ''), 85);
      if (y + lineas.length * 5 > 270) {
        doc.addPage();
        y = 20;
      }
      doc.text(lineas, 24, y);
      doc.text(String(l.cantidad ?? ''), 120, y, { align: 'right' });
      doc.text(formatearEuros(Number(l.precioUnitario) || 0), 152, y, { align: 'right' });
      doc.text(formatearEuros(Number(l.total) || 0), 186, y, { align: 'right' });
      y += lineas.length * 5 + 3;
    }

    y += 2;
    doc.setDrawColor(...marca);
    doc.line(110, y, 190, y);
    y += 7;
    const filas: [string, string][] = [
      ['Base imponible', formatearEuros(this.baseImponible(presupuesto))],
      [`IVA (${this.ivaDe(presupuesto)} %)`, formatearEuros(this.totalConIva(presupuesto) - this.baseImponible(presupuesto))],
    ];
    for (const [k, v] of filas) {
      doc.text(k, 150, y, { align: 'right' });
      doc.text(v, 186, y, { align: 'right' });
      y += 6;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Total', 150, y + 1, { align: 'right' });
    doc.text(formatearEuros(this.totalConIva(presupuesto)), 186, y + 1, { align: 'right' });

    doc.save(`presupuesto-${(presupuesto.descripcion || 'piscina').substring(0, 20)}.pdf`);
  }

  private cargarImagenBase64(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        canvas.getContext('2d')?.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = url;
    });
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
