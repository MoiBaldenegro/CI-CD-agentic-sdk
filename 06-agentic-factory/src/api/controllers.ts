import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { OrchestratorService } from '../orchestrator/orchestrator.service';
import {
  ProjectsService,
  type CreateProjectInput,
} from '../projects/projects.service';
import {
  RunsService,
  type StartRunInput,
  type StoredEvent,
} from '../runs/runs.service';

@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly runs: RunsService,
  ) {}

  @Post()
  create(@Body() body: CreateProjectInput) {
    return this.projects.create(body ?? {});
  }

  @Patch(':slug')
  update(@Param('slug') slug: string, @Body() body: { autopilot?: unknown; agent?: unknown }) {
    return this.projects.update(slug, body ?? {});
  }

  @Post(':slug/autopilot')
  @HttpCode(HttpStatus.OK)
  autopilot(@Param('slug') slug: string, @Body() body: { enabled?: unknown }) {
    return this.projects.setAutopilot(slug, body?.enabled);
  }

  @Get()
  list() {
    return this.projects.list();
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.projects.get(slug);
  }

  @Post(':slug/runs')
  @HttpCode(HttpStatus.ACCEPTED)
  startRun(@Param('slug') slug: string, @Body() body: StartRunInput) {
    return this.runs.start(slug, body ?? {});
  }

  @Get(':slug/runs')
  listRuns(@Param('slug') slug: string) {
    return this.runs.listForProject(slug);
  }
}

@Controller('orchestrator')
export class OrchestratorController {
  constructor(private readonly orchestrator: OrchestratorService) {}

  @Get()
  async status() {
    return {
      config: this.orchestrator.config,
      pause: await this.orchestrator.rateLimitPause(),
    };
  }

  /** Fuerza una vuelta del bucle sin esperar al intervalo. */
  @Post('tick')
  @HttpCode(HttpStatus.OK)
  tick() {
    return this.orchestrator.tick();
  }
}

@Controller('runs')
export class RunsController {
  constructor(private readonly runs: RunsService) {}

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.runs.get(id);
  }

  @Get(':id/events')
  events(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('after') after?: string,
  ) {
    return this.runs.eventsAfter(id, toSeq(after));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.ACCEPTED)
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    if (!this.runs.cancel(id)) {
      throw new NotFoundException('La corrida no está en curso');
    }
    return { cancelled: true };
  }

  /**
   * Server-Sent Events: primero los eventos ya guardados (después de `after`)
   * y luego los nuevos en vivo hasta que la corrida termina.
   */
  @Sse(':id/stream')
  stream(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('after') after?: string,
  ): Observable<MessageEvent> {
    const start = toSeq(after);

    return new Observable<StoredEvent>((subscriber) => {
      let lastSeq = start;
      let replaying = true;
      let liveDone = false;
      const pending: StoredEvent[] = [];

      // Evita duplicados entre lo guardado y lo que llega en vivo.
      const emit = (event: StoredEvent) => {
        if (event.seq > lastSeq) {
          lastSeq = event.seq;
          subscriber.next(event);
        }
      };

      // Primero se escucha lo vivo (en buffer) y luego se lee lo guardado,
      // para no perder eventos que lleguen entre ambos pasos.
      const live = this.runs.liveEvents(id);
      const subscription = live?.subscribe({
        next: (event) => (replaying ? pending.push(event) : emit(event)),
        complete: () => {
          liveDone = true;
          if (!replaying) {
            subscriber.complete();
          }
        },
      });

      this.runs
        .eventsAfter(id, start)
        .then((stored) => {
          stored.forEach(emit);
          pending.forEach(emit);
          replaying = false;
          if (!live || liveDone) {
            subscriber.complete();
          }
        })
        .catch((error: unknown) => subscriber.error(error));

      return () => subscription?.unsubscribe();
    }).pipe(
      map((event) => ({
        id: String(event.seq),
        type: event.kind,
        data: event,
      })),
    );
  }
}

function toSeq(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}
