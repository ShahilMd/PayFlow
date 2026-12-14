import express, { type Router } from 'express';

/**
 * Base class for module routers.
 *
 * Subclasses take their dependencies through the constructor and bind their
 * routes inside `initializeRoutes`. Registration is deliberately deferred until
 * `getRouter()` is called: a subclass constructor assigns its injected
 * dependencies *after* `super()` returns, so registering routes eagerly from
 * the base constructor would bind handlers against `undefined` dependencies.
 */
export abstract class BaseRoute {
  protected readonly router: Router = express.Router();

  private routesInitialized = false;

  protected abstract initializeRoutes(): void;

  /** Returns the router, registering the module routes on first access. */
  public getRouter(): Router {
    if (!this.routesInitialized) {
      this.routesInitialized = true;
      this.initializeRoutes();
    }

    return this.router;
  }
}
