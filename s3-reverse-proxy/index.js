const path = require('path')
const express = require('express')
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3')

try { process.loadEnvFile(path.join(__dirname, '.env')) } catch { }

const app = express()
const PORT = 8000

const {
    S3_ENDPOINT,
    S3_REGION = 'us-east-1',
    S3_ACCESS_KEY,
    S3_SECRET_KEY,
    S3_BUCKET,
    S3_FORCE_PATH_STYLE = 'true',
    OUTPUTS_PREFIX = '__outputs'
} = process.env

for (const [name, value] of Object.entries({ S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, S3_BUCKET })) {
    if (!value) {
        console.error(`Missing required env variable: ${name} (see .env.example)`)
        process.exit(1)
    }
}

// Reads objects from private self-hosted MinIO (or any S3-compatible bucket)
const s3Client = new S3Client({
    endpoint: S3_ENDPOINT,
    region: S3_REGION,
    credentials: {
        accessKeyId: S3_ACCESS_KEY,
        secretAccessKey: S3_SECRET_KEY
    },
    forcePathStyle: S3_FORCE_PATH_STYLE === 'true',
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED'
})

app.use(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD')
        return res.sendStatus(405)

    const hostname = req.hostname;
    const subdomain = hostname.split('.')[0];

    // Custom Domain - DB Query

    let filePath
    try {
        filePath = decodeURIComponent(req.path)
    } catch {
        return res.sendStatus(400)
    }
    if (filePath.includes('..')) return res.sendStatus(400)
    if (filePath.endsWith('/')) filePath += 'index.html'

    const key = `${OUTPUTS_PREFIX}/${subdomain}${filePath}`

    try {
        const object = await s3Client.send(new GetObjectCommand({
            Bucket: S3_BUCKET,
            Key: key,
            IfNoneMatch: req.headers['if-none-match']
        }))

        if (object.ContentType) res.setHeader('Content-Type', object.ContentType)
        if (object.ContentLength !== undefined) res.setHeader('Content-Length', object.ContentLength)
        if (object.ETag) res.setHeader('ETag', object.ETag)
        if (object.LastModified) res.setHeader('Last-Modified', object.LastModified.toUTCString())
        if (object.CacheControl) res.setHeader('Cache-Control', object.CacheControl)

        if (req.method === 'HEAD') {
            object.Body.destroy?.()
            return res.end()
        }

        object.Body.on('error', err => {
            console.error('Stream error:', key, err.message)
            res.destroy(err)
        })
        object.Body.pipe(res)
    } catch (err) {
        const status = err.$metadata?.httpStatusCode
        if (status === 304) return res.sendStatus(304)
        if (err.name === 'NoSuchKey' || status === 404) return res.status(404).send('Not Found')

        console.error('Storage error:', key, err.name, err.message)
        return res.status(502).send('Bad Gateway')
    }
})

app.listen(PORT, () => console.log(`Reverse Proxy Running..${PORT}`))
