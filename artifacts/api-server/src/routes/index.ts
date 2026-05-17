import { Router, type IRouter } from "express";
import healthRouter from "./health";
import accidentsRouter from "./accidents";
import claimsRouter from "./claims";
import taxonomyRouter from "./taxonomy";
import eventsRouter from "./events";
import dashboardRouter from "./dashboard";

const router: IRouter = Router();

router.use(healthRouter);
router.use(accidentsRouter);
router.use(claimsRouter);
router.use(taxonomyRouter);
router.use(eventsRouter);
router.use(dashboardRouter);

export default router;
