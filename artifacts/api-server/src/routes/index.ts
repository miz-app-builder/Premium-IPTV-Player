import { Router, type IRouter } from "express";
import healthRouter from "./health";
import uploadsRouter from "./uploads";
import accountsRouter from "./accounts";
import channelsRouter from "./channels";
import moviesRouter from "./movies";
import seriesRouter from "./series";
import favoritesRouter from "./favorites";
import progressRouter from "./progress";
import searchRouter from "./search";
import settingsRouter from "./settings";
import dashboardRouter from "./dashboard";
import categoriesRouter from "./categories";

const router: IRouter = Router();

router.use(healthRouter);
router.use(uploadsRouter);
router.use(accountsRouter);
router.use(channelsRouter);
router.use(moviesRouter);
router.use(seriesRouter);
router.use(favoritesRouter);
router.use(progressRouter);
router.use(searchRouter);
router.use(settingsRouter);
router.use(dashboardRouter);
router.use(categoriesRouter);

export default router;
