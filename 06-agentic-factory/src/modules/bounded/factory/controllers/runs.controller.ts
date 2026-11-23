import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  MessageEvent,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import {
  RUN_EVENT_STREAM,
  RunApplicationService,
  type RunEventStream,
  type StoredRunEvent,
} from 'lib/factory';
import { map, Observable } from 'rxjs';
import { seqOf } from './factory.dto';

@Controller('runs')
export class RunsController {
  constructor(
    private readonly runApplicationService: RunApplicationService,
    @Inject(RUN_EVENT_STREAM) private readonly liveEvents: RunEventStream,
  ) {}

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.runApplicationService.getRun(id);
  }

  @Get(':id/events')
  events(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('after') after?: string,
  ) {
    return this.runApplicationService.runEvents(id, seqOf(after));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.ACCEPTED)
  cancel(@Param('id', ParseUUIDPipe) id: string) {
    return this.runApplicationService.cancelRun(id);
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
    const start = seqOf(after);

    return new Observable<StoredRunEvent>((subscriber) => {
      let lastSeq = start;
      let replaying = true;
      let liveDone = false;
      const pending: StoredRunEvent[] = [];

      // Evita duplicados entre lo guardado y lo que llega en vivo.
      const emit = (event: StoredRunEvent) => {
        if (event.seq > lastSeq) {
          lastSeq = event.seq;
          subscriber.next(event);
        }
      };

      // Primero se escucha lo vivo (en buffer) y luego se lee lo guardado,
      // para no perder eventos que lleguen entre ambos pasos.
      const unsubscribe = this.liveEvents.subscribe(
        id,
        (event) => (replaying ? pending.push(event) : emit(event)),
        () => {
          liveDone = true;
          if (!replaying) subscriber.complete();
        },
      );

      this.runApplicationService
        .runEvents(id, start)
        .then((stored) => {
          stored.forEach(emit);
          pending.forEach(emit);
          replaying = false;
          if (!unsubscribe || liveDone) subscriber.complete();
        })
        .catch((error: unknown) => subscriber.error(error));

      return () => unsubscribe?.();
    }).pipe(
      map((event) => ({
        id: String(event.seq),
        type: event.kind,
        data: event,
      })),
    );
  }
}
