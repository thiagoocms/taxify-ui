import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Page } from '../../../shared/components/page/page';
import { NsuFirmsHealthComponent } from './nsu-firms-health.component';
import { NsuReadFailuresComponent } from './nsu-read-failures.component';
import { tabFromParam } from './nsu-console';

/**
 * Console "Captura NSU" (só admin da plataforma): saúde do NSU por escritório e erros de leitura. A aba fica na URL
 * (`?aba=leitura`), como os filtros de cada lista. O e-mail de alerta do backend aponta para esta rota.
 */
@Component({
  selector: 'app-nsu-console',
  standalone: true,
  imports: [RouterLink, Page, NsuFirmsHealthComponent, NsuReadFailuresComponent],
  templateUrl: './nsu-console.component.html',
  styleUrl: './nsu-console.component.scss',
})
export class NsuConsoleComponent {
  private readonly route = inject(ActivatedRoute);

  readonly tab = toSignal(this.route.queryParamMap.pipe(map((params) => tabFromParam(params.get('aba')))), {
    initialValue: tabFromParam(this.route.snapshot.queryParamMap.get('aba')),
  });
  readonly isHealth = computed(() => this.tab() === 'saude');
}
