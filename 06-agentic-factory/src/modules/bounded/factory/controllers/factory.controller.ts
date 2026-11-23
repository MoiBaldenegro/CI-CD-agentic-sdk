import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  MessageEvent,
  Post,
  Sse,
} from '@nestjs/common';
import {
  FACTORY_EVENT_PUBLISHER,
  OrchestratorApplicationService,
  type FactoryEvent,
  type FactoryEventPublisher,
} from 'lib/factory';
import { Observable } from 'rxjs';
import { Public } from '../../../../shared/auth/api-key.guard';
import { renderDashboard } from './dashboard.page';

/** Vista global de la fábrica: dashboard, estado, bandeja y eventos en vivo. */
@Controller()
export class FactoryController {
  constructor(
    private readonly orchestratorApplicationService: OrchestratorApplicationService,
    @Inject(FACTORY_EVENT_PUBLISHER)
    private readonly events: FactoryEventPublisher,
  ) {}

  /** El HTML es público; los datos pasan por la API con su guard. */
  @Public()
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  dashboard(): string {
    return renderDashboard();
  }

  @Get('state')
  state() {
    return this.orchestratorApplicationService.state();
  }

  /** Issues que necesitan a una persona, de todos los proyectos. */
  @Get('inbox')
  inbox() {
    return this.orchestratorApplicationService.inbox();
  }

  /** Eventos de la fábrica en vivo (SSE). */
  @Sse('events')
  stream(): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) =>
      this.events.subscribe((event: FactoryEvent) =>
        subscriber.next({ type: event.type, data: event }),
      ),
    );
  }

  @Get('orchestrator')
  async orchestrator() {
    return {
      config: this.orchestratorApplicationService.config,
      pause: await this.orchestratorApplicationService.rateLimitPause(),
    };
  }

  /** Fuerza una vuelta del bucle sin esperar al intervalo. */
  @Post('orchestrator/tick')
  @HttpCode(HttpStatus.OK)
  tick() {
    return this.orchestratorApplicationService.tick();
  }
}
