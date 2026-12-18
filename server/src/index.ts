import cors from 'cors'
import express from 'express'
import { initSchema } from './db.js'
import { apiRouter } from './routes/api.js'
import { seedDatabase } from './seed.js'

const app = express()
const port = Number(process.env.PORT || 3001)

app.use(cors())
app.use(express.json())

initSchema()
seedDatabase(false)

app.use('/api', apiRouter)

app.listen(port, () => {
  console.log(`CronoGrit API listening on http://localhost:${port}`)
})
