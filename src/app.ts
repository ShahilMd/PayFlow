import express  , { Application, Request, Response } from "express";
import helmet from "helmet";
import cors from "cors"

import { config } from "./infrastructure/config/env.js";
import { NotFoundError } from "./infrastructure/errors/index.js";
import errorMiddleware from "./middlewares/error.middleware.js";
import { httpLogger } from "./middlewares/httpLogger.middleware.js";
import authRouter from "./modules/auth/auth.routes.js";



// 1. Create an Express application
const app: Application = express()


// app.set("trust proxy", 1)

app.use(httpLogger)
// 2. Register Helmet (adds security HTTP headers)
app.use(helmet())

// 3. Register CORS (allows cross-origin requests)

const corsOption = {
    origin: config.CORS_ORIGIN,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true ,
    allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'Idempotency-Key'],
}

app.use(cors(corsOption))

// 4. Register JSON body parsing
app.use(express.json({limit: "10kb"}))


//5. Define health Check routes 

const baseUrl = `${config.BASE_URL}/${config.API_VERSION}`

app.get(`${baseUrl}/health`, (req: Request,res: Response) => {
    return  res.status(200).json({
        success: true,
        message:"PayFlow API is running",
        statusCode: 200,
    })
})

app.use(`${baseUrl}/auth`, authRouter )

app.use((req, _res, next) => {
  next(new NotFoundError(`Cannot ${req.method} ${req.originalUrl}`));
});

app.use(errorMiddleware)

export default app