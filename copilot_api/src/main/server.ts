import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
    const app = await NestFactory.create(AppModule);
    const port = process.env.PORT || 3000;

    await app.listen(port);
    console.log(`Copilot Server is running on http://localhost:${port}`);
}

bootstrap().catch(error => {
    console.error('Failed to start the application:', error);
    process.exit(1);
});
