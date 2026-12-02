# Zero Company standup voice worker (LiveKit Agents).
# Railway: create a service from this repo with Root Directory
# `integrations/zero-standup-voice`; this Dockerfile is detected automatically.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN useradd --create-home --uid 1000 worker

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY --chown=worker:worker . .

USER worker
# Fetch the VAD and turn-detector model files into the image.
RUN python standup_agent.py download-files

# Health endpoint of the LiveKit agent server (production mode).
EXPOSE 8081
CMD ["python", "standup_agent.py", "start"]
