"""
Optional: populate the database with a demo creator + a handful of tracks
so the app isn't empty on first run.

Run AFTER you've created the database (schema.sql) and started the backend
at least once (so the tables exist):

    cd backend
    python seed_data.py

Demo login afterwards:
    email:    demo@musicrate.app
    password: demopass123

Audio: downloads a few small royalty-free demo mp3s (SoundHelix's public
test tracks, made specifically for this kind of testing) so playback works
out of the box. Thumbnails use placehold.co placeholder images.
Needs an internet connection to run.
"""
import uuid
import httpx

from app.database import SessionLocal
from app import models
from app.security import hash_password
from app.config import settings

DEMO_TRACKS = [
    {
        "title": "Sunlit Drive",
        "description": "Bright, upbeat instrumental for a clear sunny day.",
        "weather_type": "sunny",
        "tags": ["upbeat", "instrumental", "daytime"],
        "audio_url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
        "thumbnail": "https://placehold.co/400x400/f5a623/1a1a1a?text=Sunlit+Drive",
    },
    {
        "title": "Rooftop Rain",
        "description": "Mellow, moody track that pairs well with rainy weather.",
        "weather_type": "rainy",
        "tags": ["chill", "moody", "lofi"],
        "audio_url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
        "thumbnail": "https://placehold.co/400x400/3a4a6b/ffffff?text=Rooftop+Rain",
    },
    {
        "title": "Overcast Mind",
        "description": "Slow, reflective tones for a cloudy afternoon.",
        "weather_type": "cloudy",
        "tags": ["ambient", "reflective"],
        "audio_url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
        "thumbnail": "https://placehold.co/400x400/7a7a8c/ffffff?text=Overcast+Mind",
    },
    {
        "title": "Thunder Pulse",
        "description": "High energy track that matches a stormy sky.",
        "weather_type": "stormy",
        "tags": ["energetic", "electronic"],
        "audio_url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
        "thumbnail": "https://placehold.co/400x400/2b1b40/ffffff?text=Thunder+Pulse",
    },
    {
        "title": "Snowfall Hush",
        "description": "Soft, quiet textures for a snowy day in.",
        "weather_type": "snowy",
        "tags": ["soft", "winter", "acoustic"],
        "audio_url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3",
        "thumbnail": "https://placehold.co/400x400/dfe6ed/1a1a1a?text=Snowfall+Hush",
    },
    {
        "title": "Midnight Clear",
        "description": "Calm late-night listening for a clear night sky.",
        "weather_type": "clear_night",
        "tags": ["chill", "night", "ambient"],
        "audio_url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3",
        "thumbnail": "https://placehold.co/400x400/120c26/8b5cf6?text=Midnight+Clear",
    },
    {
        "title": "Any Weather Anthem",
        "description": "Goes with literally anything outside.",
        "weather_type": "any",
        "tags": ["pop", "feel-good"],
        "audio_url": "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3",
        "thumbnail": "https://placehold.co/400x400/8b5cf6/ffffff?text=Any+Weather",
    },
]


def get_or_create_tag(db, name):
    tag = db.query(models.Tag).filter(models.Tag.name == name).first()
    if not tag:
        tag = models.Tag(name=name)
        db.add(tag)
        db.flush()
    return tag


def main():
    db = SessionLocal()
    try:
        demo_user = db.query(models.User).filter(models.User.email == "demo@musicrate.app").first()
        if not demo_user:
            demo_user = models.User(
                first_name="Demo",
                last_name="Creator",
                email="demo@musicrate.app",
                password_hash=hash_password("demopass123"),
                is_creator=True,
                bio="The built-in demo channel. Upload your own tracks from Creator Studio!",
            )
            db.add(demo_user)
            db.flush()
            db.add(models.CreatorChannel(
                user_id=demo_user.id,
                channel_name="Demo Wave",
                description="A few sample tracks across every weather mood.",
            ))
            db.commit()
            print("Created demo creator: demo@musicrate.app / demopass123")
        else:
            print("Demo creator already exists, skipping user creation.")

        existing_titles = {
            t.title for t in db.query(models.Track).filter(models.Track.creator_id == demo_user.id).all()
        }

        with httpx.Client(timeout=30.0, follow_redirects=True) as client:
            for item in DEMO_TRACKS:
                if item["title"] in existing_titles:
                    print(f"Skipping '{item['title']}' (already seeded).")
                    continue

                print(f"Downloading audio for '{item['title']}'...")
                resp = client.get(item["audio_url"])
                resp.raise_for_status()

                filename = f"{uuid.uuid4().hex}.mp3"
                with open(settings.AUDIO_DIR / filename, "wb") as f:
                    f.write(resp.content)

                track = models.Track(
                    creator_id=demo_user.id,
                    title=item["title"],
                    description=item["description"],
                    audio_path=filename,
                    thumbnail_url=item["thumbnail"],
                    weather_type=item["weather_type"],
                )
                track.tags = [get_or_create_tag(db, t) for t in item["tags"]]
                db.add(track)
                db.commit()
                print(f"Added '{item['title']}' ({item['weather_type']}).")

        print("\nDone! Log in with demo@musicrate.app / demopass123 to see the demo channel,")
        print("or just browse the Home page -- demo tracks show up for every user.")

    finally:
        db.close()


if __name__ == "__main__":
    main()
