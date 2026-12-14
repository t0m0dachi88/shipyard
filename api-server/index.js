const path = require('path')
const { spawn } = require('child_process')
const express = require('express')
const { generateSlug } = require('random-word-slugs')
const { Server } = require('socket.io')
const Redis = require('ioredis')

try { process.loadEnvFile(path.join(__dirname, '.env')) } catch { }

const app = express()
const PORT = 9000

const config = {
    REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
    BUILDER_IMAGE: process.env.BUILDER_IMAGE || 'builder-image',
    // env file with B2 keys + REDIS_URL that gets passed into the builder container
    BUILDER_ENV_FILE: path.resolve(__dirname, process.env.BUILDER_ENV_FILE || '../build-server/.env'),
    PROXY_DOMAIN: process.env.PROXY_DOMAIN || 'localhost:8000'
}

const subscriber = new Redis(config.REDIS_URL)

const io = new Server({ cors: '*' })

io.on('connection', socket => {
    socket.on('subscribe', channel => {
        socket.join(channel)
        socket.emit('message', JSON.stringify({ log: `Joined ${channel}` }))
    })
})

io.listen(9002, () => console.log('Socket Server 9002'))

app.use(express.json())

// Allow the Next.js frontend (localhost:3000) to call this API
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
})

// Runs the builder image on the local Docker engine (replaces ECS RunTask)
function runBuildContainer({ gitURL, projectSlug }) {
    const args = [
        'run', '--rm',
        '--name', `build-${projectSlug}-${Date.now()}`,
        // lets the container reach services on the host (Redis) on Linux as well
        '--add-host=host.docker.internal:host-gateway',
        '--env-file', config.BUILDER_ENV_FILE,
        '-e', `GIT_REPOSITORY__URL=${gitURL}`,
        '-e', `PROJECT_ID=${projectSlug}`,
        config.BUILDER_IMAGE
    ]

    const child = spawn('docker', args)

    child.stdout.on('data', data => process.stdout.write(`[build:${projectSlug}] ${data}`))
    child.stderr.on('data', data => process.stderr.write(`[build:${projectSlug}] ${data}`))
    child.on('error', err => console.error(`Failed to start docker for ${projectSlug}:`, err.message))
    child.on('close', code => console.log(`[build:${projectSlug}] container exited with code ${code}`))
}

app.post('/project', (req, res) => {
    const { gitURL, slug } = req.body
    const projectSlug = slug ? slug : generateSlug()

    if (!gitURL || !/^https?:\/\/\S+$/.test(gitURL))
        return res.status(400).json({ status: 'error', error: 'Invalid gitURL' })

    if (!/^[a-z0-9-]+$/.test(projectSlug))
        return res.status(400).json({ status: 'error', error: 'Slug may only contain a-z, 0-9 and -' })

    // Spin the container
    runBuildContainer({ gitURL, projectSlug })

    return res.json({ status: 'queued', data: { projectSlug, url: `http://${projectSlug}.${config.PROXY_DOMAIN}` } })
})

async function initRedisSubscribe() {
    console.log('Subscribed to logs....')
    subscriber.psubscribe('logs:*')
    subscriber.on('pmessage', (pattern, channel, message) => {
        io.to(channel).emit('message', message)
    })
}


initRedisSubscribe()

app.listen(PORT, () => console.log(`API Server Running..${PORT}`))
