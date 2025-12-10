//connecting database to node js
const express = require('express')
const sqlite3 = require('sqlite3')
const {open} = require('sqlite')
const path = require('path')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const dbpath = path.join(__dirname, 'twitterClone.db')
const app = express()
app.use(express.json())
let db = null

// function of database connection
const sqlconnection = async (request, response) => {
  try {
    db = await open({
      filename: dbpath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => console.log('server is running at 3000 port'))
  } catch (error) {
    console.log(`Db error ${error.message}`)
    process.exit(1)
  }
}
sqlconnection()

const Authentication = (request, response, next) => {
  let jwtToken
  const authoriz = request.headers['authorization']
  if (authoriz !== undefined) {
    jwtToken = authoriz.split(' ')[1]
  }
  if (jwtToken === undefined) {
    response.status(401)
    response.send('Invalid JWT Token')
  } else {
    jwt.verify(jwtToken, 'MY_SECRET_TOKEN', async (error, payload) => {
      if (error) {
        response.status(401)
        response.send('Invalid JWT Token')
      } else {
        request.username = payload.username
        request.userId = payload.userId
        next()
      }
    })
  }
}

const isUserFollowing = async (request, response, next) => {
  const {tweetId} = request.params
  const {username} = request

  const getUserQuery = `
    SELECT
      * 
    FROM 
      user 
    WHERE 
      username = '${username}';`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']

  const followingQuery = `
    SELECT 
      following_user_id 
    FROM 
      follower 
    WHERE 
      follower_user_id = ${userId};`
  const userFollowingData = await db.all(followingQuery)

  const tweetUserIdQuery = `
    SELECT 
      * 
    FROM 
      tweet 
    WHERE 
      tweet_id = ${tweetId};`
  const tweetData = await db.get(tweetUserIdQuery)
  const tweetUserID = tweetData['user_id']

  let isTweetUserIDInFollowingIds = false
  userFollowingData.forEach(each => {
    if (each['following_user_id'] === tweetUserID) {
      isTweetUserIDInFollowingIds = true
    }
  })

  if (isTweetUserIDInFollowingIds) {
    next()
  } else {
    response.status(401).send('Invalid Request')
  }
}

app.post('/login/', async (request, response) => {
  const {username, password} = request.body
  const datasql = `SELECT * FROM user WHERE username='${username}';`
  const data = await db.get(datasql)
  if (data === undefined) {
    response.status(400)
    response.send('Invalid user')
  } else {
    const com = await bcrypt.compare(password, data.password)
    if (com === true) {
      const payload = {username, userId: data.user_id}
      const jwtToken = jwt.sign(payload, 'MY_SECRET_TOKEN')
      response.send({jwtToken})
    } else {
      response.status(400)
      response.send('Invalid password')
    }
  }
})

app.post('/register/', async (request, response) => {
  const {username, password, name, gender} = request.body
  const selectUserQuery = `SELECT * FROM user WHERE username = '${username}';`
  const dbUser = await db.get(selectUserQuery)
  if (dbUser !== undefined) {
    response.status(400)
    response.send('User already exists')
  } else {
    if (password.length > 5) {
      const hashedPassword = await bcrypt.hash(request.body.password, 10)
      const createUserQuery = `
        INSERT INTO 
          user(username, password, name, gender)
        VALUES
          ( 
            '${username}',
            '${hashedPassword}',
            '${name}', 
            '${gender}'
            );`
      // Run the query with parameters
      await db.run(createUserQuery)
      response.status(200)
      response.send('User created successfully')
    } else {
      response.status(400)
      response.send('Password is too short')
    }
  }
})
/*
app.get('/user/tweets/feed/', Authentication, async (request, response) => {
  const username = request
  const gettweet = `SELECT * FROM user WHERE username='${username}';`
  const data = await db.get(gettweet)
  const userId = data['user_id']
  const gettwee = `
   SELECT 
   username,tweet,date_time AS dateTime 
   FROM 
   follower 
   INNER JOIN tweet ON follower.following_user_id=tweet.user_id
   NATURAL JOIN user
   WHERE follower.follower_user_id=${userId}
   ORDER BY 
   dateTime DESC
   LIMIT 
   4;`
  const dat = await db.all(gettwee)
  response.send(dat)
})*/
// API - 3: Get User Tweets Feed
app.get('/user/tweets/feed/', Authentication, async (request, response) => {
  const {username} = request

  const getUserQuery = `
    SELECT 
      * 
    FROM 
      user 
    WHERE 
      username = '${username}';`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']

  const query = `
    SELECT 
      username, tweet, date_time AS dateTime
    FROM 
      follower 
    INNER JOIN tweet 
      ON follower.following_user_id = tweet.user_id
    NATURAL JOIN user
    WHERE follower.follower_user_id = ${userId}
    ORDER BY 
      dateTime DESC
    LIMIT 
      4;`

  const data = await db.all(query)
  response.send(data)
})

// API - 4: Get User Following
app.get('/user/following/', Authentication, async (request, response) => {
  const {username} = request

  const getUserQuery = `
    SELECT 
      * 
    FROM 
      user 
    WHERE 
      username = '${username}';`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']

  const query = `
    SELECT  
      name 
    FROM 
      follower 
    INNER JOIN user 
      ON follower.following_user_id = user.user_id
    WHERE 
      follower_user_id = ${userId};`

  const data = await db.all(query)
  response.send(data)
})

// API - 5: Get User Followers
app.get('/user/followers/', Authentication, async (request, response) => {
  const {username} = request

  const getUserQuery = `
    SELECT 
      * 
    FROM 
      user 
    WHERE 
      username = '${username}';`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']

  const query = `
    SELECT 
      name
    FROM 
      follower 
    INNER JOIN user
      ON follower.follower_user_id = user.user_id
    WHERE 
      following_user_id = ${userId};`

  const data = await db.all(query)
  response.send(data)
})

// API - 6: Get Tweet by ID
app.get(
  '/tweets/:tweetId/',
  Authentication,
  isUserFollowing,
  async (request, response) => {
    const {tweetId} = request.params

    const query = `
    SELECT 
      tweet, COUNT() AS replies, date_time AS dateTime 
    FROM 
      tweet 
    INNER JOIN reply 
      ON tweet.tweet_id = reply.tweet_id
    WHERE 
      tweet.tweet_id = ${tweetId};`
    const data = await db.get(query)

    const likesQuery = `
    SELECT 
      COUNT() AS likes
    FROM 
      like 
    WHERE 
      tweet_id = ${tweetId};`
    const {likes} = await db.get(likesQuery)

    data.likes = likes
    response.send(data)
  },
)

// API - 7: Get Likes on Tweet
app.get(
  '/tweets/:tweetId/likes/',
  Authentication,
  isUserFollowing,
  async (request, response) => {
    const {tweetId} = request.params

    const query = `
    SELECT 
      username
    FROM 
      like 
    NATURAL JOIN 
      user
    WHERE 
      tweet_id = ${tweetId};`

    const data = await db.all(query)
    const usernamesArray = data.map(each => each.username)

    response.send({likes: usernamesArray})
  },
)

// API - 8: Get Replies on Tweet
app.get(
  '/tweets/:tweetId/replies/',
  Authentication,
  isUserFollowing,
  async (request, response) => {
    const {tweetId} = request.params

    const query = `
    SELECT 
      name, reply
    FROM 
      reply 
    NATURAL JOIN 
      user
    WHERE 
      tweet_id = ${tweetId};`

    const data = await db.all(query)

    response.send({replies: data})
  },
)

// API - 9: Get User's Tweets
app.get('/user/tweets/', Authentication, async (request, response) => {
  const {username} = request

  const getUserQuery = `
    SELECT 
      * 
    FROM 
      user 
    WHERE 
      username = '${username}';`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']

  const query = `
    SELECT 
      tweet, COUNT() AS likes, date_time AS dateTime
    FROM 
      tweet 
    INNER JOIN like 
      ON tweet.tweet_id = like.tweet_id
    WHERE 
      tweet.user_id = ${userId}
    GROUP BY 
      tweet.tweet_id;`
  let likesData = await db.all(query)

  const repliesQuery = `
    SELECT 
      tweet, COUNT() AS replies
    FROM 
      tweet 
    INNER JOIN reply 
      ON tweet.tweet_id = reply.tweet_id
    WHERE 
      tweet.user_id = ${userId}
    GROUP BY 
      tweet.tweet_id;`

  const repliesData = await db.all(repliesQuery)

  likesData.forEach(each => {
    for (let data of repliesData) {
      if (each.tweet === data.tweet) {
        each.replies = data.replies
        break
      }
    }
  })

  response.send(likesData)
})

// API - 10: Post a Tweet
app.post('/user/tweets/', Authentication, async (request, response) => {
  const {tweet} = request.body
  const {username} = request
  const getUserQuery = `
    SELECT 
      * 
    FROM 
      user 
    WHERE 
      username = '${username}';`
  const dbUser = await db.get(getUserQuery)
  const userId = dbUser['user_id']
  const query = `
    INSERT INTO 
      tweet (tweet, user_id) 
    VALUES (
      '${tweet}', 
      ${userId}
    );`
  await db.run(query)
  response.send('Created a Tweet')
})

app.delete('/tweets/:tweetId/', Authentication, async (request, response) => {
  const {tweetId} = request.params // Correct: from the URL path
  const {userId} = request
  const de = `
   SELECT 
    * 
   FROM
   tweet
    WHERE user_id='${userId}' AND tweet_id='${tweetId}';`
  const d = await db.get(de)
  if (d === undefined) {
    response.status(401)
    response.send('Invalid Request')
  } else {
    const deleteTweetQuery = `DELETE FROM tweet WHERE tweet_id = '${tweetId}';`
    await db.run(deleteTweetQuery)
    response.send('Tweet Removed')
  }
})
module.exports = app
