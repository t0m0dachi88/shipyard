const { exec } = require('child_process')
const path = require('path')
const fs = require('fs')
const { S3Client, PutObjectCommand, HeadBucketCommand, CreateBucketCommand } = require('@aws-sdk/client-s3')
const mime = require('mime-types')
const Redis = require('ioredis')

// Load .env when running script.js directly (outside Docker).
// Inside Docker the variables come from `docker run --env-file`.
try { process.loadEnvFile(path.join(__dirname, '.env')) } catch { }

const {
    PROJECT_ID,
    REDIS_URL = 'redis://localhost:6379',
    S3_ENDPOINT,
    S3_REGION = 'us-east-1',
    S3_ACCESS_KEY,
    S3_SECRET_KEY,
    S3_BUCKET,
    S3_FORCE_PATH_STYLE = 'true'
} = process.env

for (const [name, value] of Object.entries({ PROJECT_ID, S3_ENDPOINT, S3_ACCESS_KEY, S3_SECRET_KEY, S3_BUCKET })) {
    if (!value) {
        console.error(`Missing required env variable: ${name}`)
        process.exit(1)
    }
}

const publisher = new Redis(REDIS_URL)

// Self-hosted MinIO (or any S3-compatible object storage)
const s3Client = new S3Client({
    endpoint: S3_ENDPOINT,
    region: S3_REGION,
    credentials: {
        accessKeyId: S3_ACCESS_KEY,
        secretAccessKey: S3_SECRET_KEY
    },
    // Required for MinIO / IP-based endpoints (uses http://host:port/bucket/key instead of bucket.host:port/key)
    forcePathStyle: S3_FORCE_PATH_STYLE === 'true',
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED'
})


function publishLog(log) {
    return publisher.publish(`logs:${PROJECT_ID}`, JSON.stringify({ log }))
}

async function finish(code) {
    await publisher.quit()
    process.exit(code)
}

async function init() {
    console.log('Executing script.js')
    publishLog('Build Started...')
    const outDirPath = path.join(__dirname, 'output')

    const p = exec(`cd ${outDirPath} && npm install && npm run build`)

    p.stdout.on('data', function (data) {
        console.log(data.toString())
        publishLog(data.toString())
    })

    // npm writes warnings/progress to stderr too, so forward it as-is
    p.stderr.on('data', function (data) {
        console.error(data.toString())
        publishLog(data.toString())
    })

    p.on('close', async function (code) {
        if (code !== 0) {
            console.error(`Build failed with exit code ${code}`)
            await publishLog(`Build Failed (exit code ${code})`)
            return finish(1)
        }

        console.log('Build Complete')
        publishLog(`Build Complete`)

        try {
            try {
                await s3Client.send(new HeadBucketCommand({ Bucket: S3_BUCKET }))
            } catch (bucketErr) {
                if (bucketErr.$metadata?.httpStatusCode === 404 || bucketErr.name === 'NotFound') {
                    await s3Client.send(new CreateBucketCommand({ Bucket: S3_BUCKET }))
                }
            }

            const distFolderPath = path.join(__dirname, 'output', 'dist')
            const distFolderContents = fs.readdirSync(distFolderPath, { recursive: true })

            publishLog(`Starting to upload`)
            for (const file of distFolderContents) {
                const filePath = path.join(distFolderPath, file)
                if (fs.lstatSync(filePath).isDirectory()) continue;

                // Object keys must always use forward slashes
                const key = `__outputs/${PROJECT_ID}/${file.split(path.sep).join('/')}`

                console.log('uploading', filePath)
                publishLog(`uploading ${file}`)

                const command = new PutObjectCommand({
                    Bucket: S3_BUCKET,
                    Key: key,
                    Body: fs.readFileSync(filePath),
                    ContentType: mime.lookup(filePath) || 'application/octet-stream'
                })

                await s3Client.send(command)
                publishLog(`uploaded ${file}`)
                console.log('uploaded', filePath)
            }
            await publishLog(`Done`)
            console.log('Done...')
            return finish(0)
        } catch (err) {
            console.error('Upload failed', err)
            await publishLog(`error: Upload failed - ${err.message}`)
            return finish(1)
        }
    })
}

init()
